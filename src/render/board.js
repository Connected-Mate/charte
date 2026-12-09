// The brand board: one 3200×2000 image, a bento grid of big tiles like a studio board.
// Hero lockup on primary · brand world · symbol · three "brand in use" mockups · palette by share · type.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseSpec } from '../spec.js';
import { htmlToPng, fontFaceCss, fontId, FONTS_DIR } from './browser.js';
import { brandDir } from '../lib/out.js';

export const BOARD_W = 3200;
export const BOARD_H = 2000;

// ---------- colour helpers ----------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (arr) => '#' + arr.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// French typography: a space before : ; ! ? » and after « must not break (no colon alone at the start of a line)
const frenchSpaces = (s) => s.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const esc = (s) => frenchSpaces(String(s ?? '')).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function svgUri(svg) {
  let s = String(svg).trim();
  if (!/viewBox=/.test(s)) {
    const w = s.match(/<svg[^>]*?\swidth="([\d.]+)/)?.[1];
    const h = s.match(/<svg[^>]*?\sheight="([\d.]+)/)?.[1];
    if (w && h) s = s.replace('<svg', `<svg viewBox="0 0 ${w} ${h}"`);
  }
  return `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
}
const pngUri = (buf) => `data:image/png;base64,${Buffer.from(buf).toString('base64')}`;

async function loadDeps() {
  const [geometry, wordmark, world] = await Promise.all([
    import('../lib/geometry.js'), import('../lib/wordmark.js'), import('../lib/world.js'),
  ]);
  return {
    symbolToSvg: geometry.symbolToSvg,
    wordmarkToSvg: wordmark.wordmarkToSvg,
    lockupSvg: wordmark.lockupSvg,
    gradientPng: world.gradientPng,
    patternSvg: world.patternSvg,
    treatImage: world.treatImage,
  };
}

async function familyName(id) {
  try {
    const catalog = JSON.parse(await readFile(path.join(FONTS_DIR, 'catalog.json'), 'utf8'));
    const hit = (Array.isArray(catalog) ? catalog : catalog.fonts ?? []).find((f) => f.id === id);
    if (hit?.family) return hit.family;
  } catch { /* no catalog yet */ }
  return id.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// ---------- the pieces every tile draws from ----------
async function buildKit(spec, deps) {
  const role = (r) => spec.palette.find((c) => c.role === r)?.hex;
  const primary = role('primary') ?? spec.palette[0].hex;
  const lightest = [...spec.palette].sort((a, b) => luminance(b.hex) - luminance(a.hex))[0].hex;
  const darkest = [...spec.palette].sort((a, b) => luminance(a.hex) - luminance(b.hex))[0].hex;
  const paper = role('paper') ?? lightest;
  const ink = role('ink') ?? darkest;
  const accent = role('accent') ?? ink;
  const support = role('support') ?? mix(paper, primary, 0.25);
  // readable colour on a background: paper or ink, whichever contrasts more
  const on = (bg) => (contrast(bg, paper) >= contrast(bg, ink) ? paper : ink);
  // a brand colour for a mark on a background: primary if it shows, else the readable one
  const markOn = (bg) => (contrast(bg, primary) >= 2.2 ? primary : on(bg));

  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const symbol = (colour) => memo(`s${colour}`, () => svgUri(deps.symbolToSvg(spec, colour ? { size: 512, colour } : { size: 512 })));
  const wordmark = (colour) => memo(`w${colour}`, () => {
    const out = deps.wordmarkToSvg(spec, { colour });
    return { uri: svgUri(out.svg), ratio: out.width / out.height };
  });
  const lockup = (layout, colour) => memo(`l${layout}${colour}`, () => svgUri(deps.lockupSvg(spec, { layout, colour })));

  // brand world art: the owner's photo in brand colours, else the gradient, else the pattern
  let art = null; // { uri, tone } — tone = average colour, to choose the text colour on top
  const photo = spec.world?.images?.find((p) => existsSync(p));
  if (photo) art = await rasterArt(await deps.treatImage(spec, photo, { w: 1600, h: 760 }));
  else if (spec.world?.gradient) art = await rasterArt(await deps.gradientPng(spec, { w: 1600, h: 760 }));
  let pattern = null;
  if (spec.world?.pattern) pattern = svgUri(await deps.patternSvg(spec, art ? { w: 560, h: 720 } : { w: 780, h: 720 }));

  // never trust the role names for light/dark: a brand can have a dark paper and a light ink
  const dark = luminance(ink) <= luminance(paper) ? ink : paper;
  const light = dark === ink ? paper : ink;
  // real content for the mockups: the owner's facts, the ones with numbers (hours, prices) first
  const facts = (spec.business.facts ?? []).map((f) => f.trim().replace(/\.$/, '')).filter((f) => f && !/^\[placeholder\]/i.test(f));
  const ranked = [...facts.filter((f) => /\d/.test(f)), ...facts.filter((f) => !/\d/.test(f))];
  const display = fontId(spec.type.display);
  const text = fontId(spec.type.text);
  const line = spec.tagline?.trim() || spec.sentence.trim();
  const say = (i, max = 70) => {
    const pool = ranked.filter((f) => f.length <= max);
    if (pool.length) return pool[i % pool.length];
    return line.length <= max ? line : spec.name;
  };
  return { spec, primary, paper, ink, dark, light, accent, support, on, markOn, facts: ranked, say, symbol, wordmark, lockup, art, pattern, display, text, line };
}

async function rasterArt(buf) {
  const { channels } = await sharp(buf).stats();
  return { uri: pngUri(buf), tone: toHex(channels.slice(0, 3).map((c) => c.mean)) };
}

// Full-bleed brand art as a CSS background, the colour to write on it (ink or paper, whichever
// contrasts more with the art) and a soft scrim of the opposite colour to lay under the text.
function artFill(k) {
  if (!k.art) return { css: `background:${k.ink};`, on: k.on(k.ink), tone: k.ink, scrim: () => '' };
  const on = k.on(k.art.tone);
  const veil = on === k.paper ? k.ink : k.paper;
  const rgba = (a) => `rgba(${rgb(veil).join(',')},${a})`;
  const shapes = {
    top: (s) => `linear-gradient(180deg,${rgba(0.82 * s)} 0%,${rgba(0.6 * s)} 34%,${rgba(0)} 72%)`,
    bottom: (s) => `linear-gradient(0deg,${rgba(0.86 * s)} 0%,${rgba(0.66 * s)} 40%,${rgba(0)} 78%)`,
    topleft: (s) => `radial-gradient(125% 120% at 0% 0%,${rgba(0.86 * s)} 0%,${rgba(0.7 * s)} 36%,${rgba(0)} 74%)`,
  };
  const scrim = (side = 'topleft', strength = 1) => `<div style="position:absolute;inset:0;pointer-events:none;background:${shapes[side](strength)}"></div>`;
  return { css: `background:url('${k.art.uri}') center/cover;`, on, tone: k.art.tone, scrim };
}

const wm = (k, colour, height, extra = '') => {
  const w = k.wordmark(colour);
  return `<img src="${w.uri}" style="height:${height}px;width:${Math.round(height * w.ratio)}px;${extra}">`;
};
const sym = (k, colour, size, extra = '') => `<img src="${k.symbol(colour)}" style="width:${size}px;height:${size}px;${extra}">`;
// wordmark that never gets wider than maxW
const wmFit = (k, colour, height, maxW, extra = '') => wm(k, colour, Math.min(height, maxW / k.wordmark(colour).ratio), extra);
const lineSize = (str, base) => Math.round(base * (str.length <= 24 ? 1 : str.length <= 44 ? 0.8 : str.length <= 70 ? 0.62 : str.length <= 110 ? 0.5 : 0.4));

// ---------- brand in use: each mockup is drawn in a 759×640 stage, bg = tile colour ----------
// Every mockup carries something only this business can say: say(i) = a fact from the spec, never invented copy.
const dropShadow = (bg, y = 36, blur = 70) => `0 ${y}px ${blur}px ${mix(bg, '#000000', 0.62)}70, 0 8px 16px ${mix(bg, '#000000', 0.62)}45`;
// light from the top-left across a flat surface
const sheen = (strength = 1) => `<div style="position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(112deg,rgba(255,255,255,${0.2 * strength}) 0%,rgba(255,255,255,0) 40%,rgba(0,0,0,0) 60%,rgba(0,0,0,${0.14 * strength}) 100%)"></div>`;
const small = (k, colour, px, str, extra = '') => `<div style="font:500 ${px}px/1.3 '${k.text}';color:${colour};text-wrap:balance;${extra}">${esc(str)}</div>`;

const mockups = {
  card(k, bg, i) {
    const front = contrast(bg, k.paper) < 1.25 ? k.ink : k.paper;
    const back = contrast(bg, k.primary) < 1.25 ? k.accent : k.primary;
    const lines = [k.say(i, 64), k.say(i + 1, 64)].filter((v, n, a) => a.indexOf(v) === n);
    return `
      <div style="position:absolute;left:226px;top:70px;width:452px;height:274px;background:${back};border-radius:11px;transform:rotate(8deg);box-shadow:${dropShadow(bg)};padding:32px 34px;display:flex;flex-direction:column;justify-content:space-between">
        ${sheen()}
        ${sym(k, k.on(back), 92, 'align-self:flex-end')}
      </div>
      <div style="position:absolute;left:82px;top:262px;width:452px;height:274px;background:${front};border-radius:11px;transform:rotate(-5deg);box-shadow:${dropShadow(bg, 30, 56)};padding:34px 36px;display:flex;flex-direction:column;justify-content:space-between">
        ${sheen(0.7)}
        ${wmFit(k, k.markOn(front), 46, 300)}
        <div style="display:flex;flex-direction:column;gap:6px">${lines.map((l) => small(k, k.on(front), 20, l, 'max-width:380px;text-wrap:pretty')).join('')}</div>
      </div>`;
  },
  social(k, bg, i) {
    const a = artFill(k);
    const cardBg = k.light;
    const fg = k.on(cardBg);
    const dot = contrast(cardBg, k.primary) >= 1.5 ? k.primary : k.on(cardBg);
    return `
      <div style="position:absolute;left:174px;top:22px;width:412px;border-radius:20px;overflow:hidden;background:${cardBg};box-shadow:${dropShadow(bg)}">
        <div style="height:72px;display:flex;align-items:center;gap:14px;padding:0 20px">
          <div style="width:42px;height:42px;border-radius:50%;background:${dot};display:grid;place-items:center">${sym(k, k.on(dot), 28)}</div>
          ${wmFit(k, fg, 22, 200)}
        </div>
        <div style="position:relative;height:412px;${a.css}padding:32px;display:flex;align-items:flex-start">
          ${a.scrim('top')}
          <div style="position:relative;font:500 ${lineSize(k.line, 60)}px/1.02 '${k.display}';letter-spacing:-0.02em;color:${a.on};text-wrap:balance">${esc(k.line)}</div>
        </div>
        <div style="padding:18px 20px 22px">${small(k, fg, 22, k.say(i, 90), 'text-wrap:pretty')}</div>
      </div>`;
  },
  poster(k, bg, i) {
    const a = artFill(k);
    return `
      <div style="position:absolute;left:196px;top:44px;width:368px;height:552px;${a.css}box-shadow:${dropShadow(bg, 26, 50)};padding:34px;display:flex;flex-direction:column;justify-content:space-between">
        ${a.scrim('bottom', 0.92)}
        ${a.scrim('topleft', 0.7)}
        ${sym(k, a.on, 78, 'position:relative')}
        <div style="position:relative">
          <div style="font:500 ${lineSize(k.line, 60)}px/1.0 '${k.display}';letter-spacing:-0.02em;color:${a.on};text-wrap:balance">${esc(k.line)}</div>
          <div style="height:3px;background:${a.on};margin:22px 0 16px"></div>
          ${small(k, a.on, 21, k.say(i, 90), 'margin-bottom:22px;text-wrap:pretty')}
          ${wmFit(k, a.on, 28, 220)}
        </div>
        ${sheen(0.6)}
      </div>`;
  },
  sign(k, bg, i) {
    const metal = mix(bg, k.on(bg), 0.72);
    const metalDark = mix(metal, '#000000', 0.25);
    const face = contrast(bg, k.primary) < 1.3 ? k.accent : k.primary;
    const cast = `${mix(bg, '#000000', 0.62)}66`;
    return `
      <div style="position:absolute;left:0;top:104px;width:560px;height:16px;background:linear-gradient(${metal},${metalDark});border-radius:0 8px 8px 0;box-shadow:14px 26px 18px ${cast}"></div>
      <div style="position:absolute;left:0;top:52px;width:30px;height:122px;background:linear-gradient(90deg,${metalDark},${metal});border-radius:0 7px 7px 0;box-shadow:10px 16px 16px ${cast}"></div>
      <div style="position:absolute;left:226px;top:120px;width:8px;height:40px;background:${metalDark}"></div>
      <div style="position:absolute;left:486px;top:120px;width:8px;height:40px;background:${metalDark}"></div>
      <div style="position:absolute;left:214px;top:222px;width:376px;height:396px;border-radius:24px;background:${cast};filter:blur(22px)"></div>
      <div style="position:absolute;left:160px;top:158px;width:400px;height:420px;background:${face};border-radius:16px;box-shadow:inset 0 0 0 10px ${mix(face, '#000000', 0.13)}, inset 0 0 0 12px ${mix(face, '#ffffff', 0.2)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:0 44px">
        ${sheen()}
        ${sym(k, k.on(face), 150)}
        ${wmFit(k, k.on(face), 44, 280)}
        ${small(k, k.on(face), 24, k.say(i, 62), 'text-align:center')}
      </div>`;
  },
  app(k, bg, i) {
    const a = artFill(k);
    const screen = k.paper;
    const fg = k.on(screen);
    const dot = contrast(screen, k.primary) >= 1.6 ? k.primary : k.accent;
    const shell = mix(k.dark, '#000000', 0.45);
    // rows are facts, never the headline again; long facts are fine here (small text, full width)
    const rows = [];
    for (const r of [0, 1, 2].map((n) => k.say(i + n, 120))) {
      if (r === k.line || r === k.spec.name || rows.includes(r)) continue;
      if (rows.join('').length + r.length > 240) break; // the screen holds about 240 characters above the footer
      rows.push(r);
    }
    return `
      <div style="position:absolute;left:226px;top:26px;width:308px;height:588px;background:linear-gradient(120deg,${mix(shell, '#ffffff', 0.22)},${shell} 30%);border-radius:54px;padding:11px;box-shadow:${dropShadow(bg, 40, 80)}">
        <div style="position:relative;width:100%;height:100%;background:${screen};border-radius:44px;overflow:hidden;display:flex;flex-direction:column">
          <div style="position:relative;height:196px;${a.css}display:flex;align-items:flex-end;padding:18px 20px">
            ${a.scrim('bottom', 0.85)}
            <div style="position:relative;font:500 ${lineSize(k.line, 31)}px/1.04 '${k.display}';letter-spacing:-0.015em;color:${a.on};text-wrap:balance">${esc(k.line)}</div>
          </div>
          <div style="position:absolute;left:50%;top:10px;width:84px;height:24px;margin-left:-42px;background:${shell};border-radius:12px"></div>
          <div style="padding:8px 20px 0;flex:1;display:flex;flex-direction:column">
            ${rows.map((r) => `<div style="display:flex;gap:11px;align-items:flex-start;padding:11px 0;border-bottom:1.5px solid ${mix(screen, fg, 0.14)}"><div style="flex:none;width:9px;height:9px;border-radius:50%;margin-top:5px;background:${dot}"></div>${small(k, fg, 16, r, 'text-wrap:pretty')}</div>`).join('')}
            <div style="margin:auto 0 20px;display:flex;align-items:center;justify-content:space-between">${wmFit(k, k.markOn(screen), 19, 150)}${sym(k, k.markOn(screen), 30)}</div>
          </div>
        </div>
      </div>`;
  },
  bag(k, bg, i) {
    const body = contrast(bg, k.primary) < 1.3 ? k.paper : k.primary;
    const rope = mix(body, '#000000', 0.28);
    return `
      <svg style="position:absolute;left:254px;top:22px" width="250" height="150" viewBox="0 0 250 150" fill="none"><path d="M40 150 V70 a85 62 0 0 1 170 0 V150" stroke="${rope}" stroke-width="9"/></svg>
      <div style="position:absolute;left:174px;top:136px;width:410px;height:462px;background:${body};box-shadow:${dropShadow(bg)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;padding:20px 50px 0">
        <div style="position:absolute;left:0;top:0;right:0;height:36px;background:${mix(body, '#000000', 0.1)}"></div>
        <div style="position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,rgba(255,255,255,.12),rgba(255,255,255,0) 22%,rgba(0,0,0,0) 80%,rgba(0,0,0,.16) 88%,rgba(0,0,0,.05) 100%)"></div>
        <div style="position:absolute;left:0;right:0;bottom:0;height:70px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.1))"></div>
        ${sym(k, k.on(body), 170, 'position:relative')}
        ${wmFit(k, k.on(body), 38, 280, 'position:relative')}
        ${small(k, k.on(body), 22, k.say(i, 62), 'position:relative;text-align:center')}
      </div>`;
  },
  tote(k, bg, i) {
    const cloth = contrast(bg, k.light) < 1.25 ? k.primary : k.light;
    const strap = mix(cloth, '#000000', 0.1);
    return `
      <svg style="position:absolute;left:264px;top:10px" width="230" height="200" viewBox="0 0 230 200" fill="none"><path d="M24 200 V110 a91 86 0 0 1 182 0 V200" stroke="${strap}" stroke-width="26"/></svg>
      <div style="position:absolute;left:184px;top:184px;width:390px;height:420px;background:${cloth};border-radius:2px 2px 9px 9px;box-shadow:${dropShadow(bg)}, inset 0 12px 0 ${strap};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:14px 46px 0">
        <div style="position:absolute;inset:0;border-radius:inherit;background:linear-gradient(100deg,rgba(255,255,255,.14),rgba(0,0,0,0) 30%,rgba(0,0,0,.05) 52%,rgba(0,0,0,0) 60%,rgba(0,0,0,.12) 100%)"></div>
        ${sym(k, k.markOn(cloth), 180, 'position:relative')}
        ${wmFit(k, k.on(cloth), 34, 270, 'position:relative')}
        ${small(k, k.on(cloth), 22, k.say(i, 62), 'position:relative;text-align:center')}
      </div>`;
  },
  cup(k, bg, i) {
    const body = contrast(bg, k.light) < 1.25 ? mix(k.light, k.dark, 0.1) : k.light;
    const band = contrast(body, k.primary) < 1.3 ? k.accent : k.primary;
    const lid = contrast(bg, k.dark) < 1.4 ? band : k.dark;
    const fact = k.say(i, 40);
    return `
      <div style="position:absolute;left:0;top:0;width:759px;height:640px;filter:drop-shadow(0 34px 34px ${mix(bg, '#000000', 0.62)}66)">
        <div style="position:absolute;left:226px;top:72px;width:308px;height:22px;background:${lid};border-radius:11px 11px 4px 4px"></div>
        <div style="position:absolute;left:214px;top:92px;width:332px;height:38px;background:linear-gradient(90deg,${mix(lid, '#ffffff', 0.18)},${lid} 35%,${mix(lid, '#000000', 0.25)});border-radius:8px"></div>
        <div style="position:absolute;left:232px;top:130px;width:296px;height:450px;background:${body};clip-path:polygon(0 0,100% 0,86% 100%,14% 100%)"></div>
        <div style="position:absolute;left:232px;top:226px;width:296px;height:240px;background:${band};clip-path:polygon(3% 0,97% 0,89.5% 100%,10.5% 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:0 50px">
          ${sym(k, k.on(band), 96)}
          ${wmFit(k, k.on(band), 24, 170)}
          ${fact.length <= 40 ? small(k, k.on(band), 14, fact, 'text-align:center') : ''}
        </div>
        <div style="position:absolute;left:232px;top:130px;width:296px;height:450px;clip-path:polygon(0 0,100% 0,86% 100%,14% 100%);background:linear-gradient(90deg,rgba(0,0,0,.14),rgba(255,255,255,.16) 24%,rgba(0,0,0,0) 46%,rgba(0,0,0,.05) 70%,rgba(0,0,0,.22))"></div>
      </div>`;
  },
  packaging(k, bg, i) {
    const box = contrast(bg, k.primary) < 1.3 ? k.paper : k.primary;
    const label = k.on(box);
    return `
      <div style="position:absolute;left:0;top:0;width:759px;height:640px;filter:drop-shadow(0 36px 34px ${mix(bg, '#000000', 0.62)}66)">
        <div style="position:absolute;left:160px;top:96px;width:440px;height:96px;background:linear-gradient(${mix(box, '#ffffff', 0.26)},${mix(box, '#ffffff', 0.12)});clip-path:polygon(13% 0,87% 0,100% 100%,0 100%)"></div>
        <div style="position:absolute;left:160px;top:191px;width:440px;height:380px;background:linear-gradient(100deg,${mix(box, '#ffffff', 0.06)},${box} 40%,${mix(box, '#000000', 0.12)})"></div>
        <div style="position:absolute;left:344px;top:96px;width:72px;height:180px;background:${mix(box, '#000000', 0.16)};clip-path:polygon(8% 0,92% 0,100% 53%,100% 100%,0 100%,0 53%)"></div>
        <div style="position:absolute;left:196px;top:316px;width:368px;height:216px;background:${label};display:flex;align-items:center;gap:24px;padding:0 28px">
          ${sym(k, k.markOn(label), 104, 'flex:none')}
          <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
            ${wmFit(k, k.on(label), 30, 190)}
            ${small(k, k.on(label), 18, k.say(i, 70), 'text-wrap:pretty')}
          </div>
        </div>
      </div>`;
  },
  van(k, bg, i) {
    const body = contrast(bg, k.primary) < 1.3 ? k.paper : k.primary;
    const glass = mix(k.dark, k.light, 0.14);
    const tyre = mix(k.dark, '#000000', 0.55);
    const shade = mix(bg, '#000000', 0.62);
    const hi = mix(body, '#ffffff', 0.2);
    const lo = mix(body, '#000000', 0.16);
    return `
      <div style="position:absolute;left:60px;top:512px;width:640px;height:30px;border-radius:50%;background:${shade}55;filter:blur(12px)"></div>
      <svg style="position:absolute;left:54px;top:140px" width="650" height="390" viewBox="0 0 650 390">
        <defs><linearGradient id="vb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".3" stop-color="${body}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
        <linearGradient id="vg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(glass, '#ffffff', 0.35)}"/><stop offset=".5" stop-color="${glass}"/></linearGradient></defs>
        <path d="M24 60 a26 26 0 0 1 26 -26 H440 c30 0 44 10 60 34 l54 82 c40 6 62 22 62 62 v94 a16 16 0 0 1 -16 16 H40 a16 16 0 0 1 -16 -16 Z" fill="url(#vb)"/>
        <path d="M452 62 h-2 v96 h112 l-48 -74 c-10 -16 -22 -22 -40 -22 Z" fill="url(#vg)"/>
        <rect x="24" y="286" width="592" height="16" fill="${mix(body, '#000000', 0.22)}"/>
        <rect x="430" y="40" width="3" height="270" fill="${mix(body, '#000000', 0.2)}"/>
        <rect x="468" y="176" width="34" height="8" rx="4" fill="${mix(body, '#000000', 0.3)}"/>
        <rect x="598" y="206" width="18" height="30" rx="6" fill="${k.light}"/>
        <path d="M70 326 a70 70 0 0 1 140 0 Z M430 326 a70 70 0 0 1 140 0 Z" fill="${mix(body, '#000000', 0.45)}"/>
        <circle cx="140" cy="326" r="58" fill="${tyre}"/><circle cx="140" cy="326" r="27" fill="${k.light}"/><circle cx="140" cy="326" r="9" fill="${tyre}"/>
        <circle cx="500" cy="326" r="58" fill="${tyre}"/><circle cx="500" cy="326" r="27" fill="${k.light}"/><circle cx="500" cy="326" r="9" fill="${tyre}"/>
      </svg>
      <div style="position:absolute;left:100px;top:196px;width:370px;display:flex;align-items:center;gap:20px">
        ${sym(k, k.on(body), 104, 'flex:none')}
        <div style="display:flex;flex-direction:column;gap:10px;min-width:0">
          ${wmFit(k, k.on(body), 40, 230)}
          ${small(k, k.on(body), 18, k.say(i, 62), 'text-wrap:pretty')}
        </div>
      </div>`;
  },
};

// ---------- tiles ----------
function heroTile(k) {
  const fg = k.on(k.primary);
  return `<div class="tile hero" style="background:${k.primary}">
    <img src="${k.lockup('horizontal', fg)}" style="width:58%;max-height:44%;object-fit:contain">
  </div>`;
}

function worldTile(k) {
  const a = artFill(k);
  // gradient or photo on the left with the line; the pattern, when there is one, as a band on the right
  const band = k.pattern ? (k.art ? 560 : 780) : 0;
  const giant = !k.art && !k.pattern
    ? `<img src="${k.symbol(k.markOn(k.ink))}" style="position:absolute;right:-170px;bottom:-250px;width:900px;height:900px">` : '';
  const lineMax = band ? 1546 - band - 130 : giant ? 780 : 1180;
  const size = Math.round(lineSize(k.line, 150) * (band || giant ? 0.86 : 1));
  return `<div class="tile world" style="${a.css}">
    ${giant}
    ${a.scrim('topleft')}
    ${band ? `<div style="position:absolute;right:0;top:0;bottom:0;width:${band}px;background:url('${k.pattern}') center/cover"></div>` : ''}
    <div class="world-line" style="max-width:${lineMax}px;font:500 ${size}px/0.98 '${k.display}';color:${a.on}">${esc(k.line)}</div>
    ${band || giant ? '' : sym(k, a.on, 150, 'position:absolute;right:64px;bottom:60px')}
  </div>`;
}

function symbolTile(k) {
  const bg = k.paper;
  const fg = k.on(bg);
  return `<div class="tile symbol" style="background:${bg}">
    ${sym(k, contrast(bg, k.primary) >= 1.6 ? null : fg, 360)}
    <div class="meaning" style="color:${fg};font:500 30px/1.25 '${k.text}'">${esc(k.spec.symbol.meaning)}</div>
  </div>`;
}

function useTile(k, kind, bg, i) {
  const lit = `radial-gradient(130% 105% at 20% 6%,${mix(bg, '#ffffff', 0.13)} 0%,${bg} 50%,${mix(bg, '#000000', 0.16)} 100%)`;
  return `<div class="tile use" style="background:${lit}"><div class="stage">${mockups[kind](k, bg, i)}</div></div>`;
}

function paletteTile(k) {
  const total = k.spec.palette.reduce((s, c) => s + (c.share || 0), 0) || 1;
  const strips = k.spec.palette.map((c) => {
    const pct = ((c.share || 0) / total) * 100;
    const fg = k.on(c.hex);
    const slim = pct < 11;
    const shareText = `${Math.round(c.share)}%`;
    return `<div class="strip${slim ? ' slim' : ''}" style="flex:${Math.max(pct, 5)} 1 0;background:${c.hex};color:${fg}">
      <div class="c-name" style="font-family:'${k.display}'">${esc(c.name)}</div>
      <div class="c-meta" style="font-family:'${k.text}'"><b>${shareText}</b><span>${c.hex.toUpperCase()}</span></div>
    </div>`;
  }).join('');
  return `<div class="tile palette">${strips}</div>`;
}

function typeTile(k, names) {
  const bg = k.ink;
  const fg = k.on(bg);
  const soft = mix(bg, fg, 0.66);
  const hi = contrast(bg, k.primary) >= 3 ? k.primary : contrast(bg, k.accent) >= 3 ? k.accent : fg;
  // the idea, set large: the sentence — or, when the sentence is already the big line of the world tile, the strongest fact
  const sentence = k.spec.sentence.trim();
  const big = k.line === sentence && k.facts.length ? k.facts[0] : sentence;
  const size = big.length <= 70 ? 70 : big.length <= 105 ? 60 : big.length <= 140 ? 47 : big.length <= 180 ? 41 : 35;
  const same = k.display === k.text;
  return `<div class="tile type" style="background:${bg};color:${fg}">
    <div class="aa" style="font-family:'${k.display}';color:${hi}">Aa</div>
    <div class="type-right">
      <div class="t-big" style="font-family:'${k.display}';font-size:${size}px">${esc(big.length > 230 ? big.slice(0, 228).replace(/\s+\S*$/, '') + '…' : big)}</div>
      <div class="t-foot" style="font-family:'${k.text}';color:${soft}"><span><b style="font-family:'${k.display}';color:${fg}">${esc(names.display)}</b>${same ? '' : ` &nbsp;${/^fr/i.test(k.spec.business.locale ?? '') ? 'avec' : 'with'}&nbsp; <b style="color:${fg}">${esc(names.text)}</b>`}</span><span>ABCDEFGHIJKLM abcdefghijklm 0123456789</span></div>
    </div>
  </div>`;
}

export async function boardHtml(input, { deps } = {}) {
  const spec = parseSpec(input);
  const k = await buildKit(spec, deps ?? await loadDeps());
  const names = { display: await familyName(k.display), text: await familyName(k.text) };

  const kinds = [...new Set(spec.applications)].filter((a) => mockups[a]).slice(0, 3);
  for (const fallback of ['sign', 'social', 'card']) if (kinds.length < 3 && !kinds.includes(fallback)) kinds.push(fallback);
  const useBgs = [k.support, k.accent, mix(k.paper, k.ink, 0.07)];

  const css = `${fontFaceCss([k.display, k.text])}
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${BOARD_W}px;height:${BOARD_H}px;overflow:hidden}
  body{background:#1d1d1f;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
  img{display:block}
  .board{width:${BOARD_W}px;height:${BOARD_H}px;padding:40px;display:grid;gap:28px;
    grid-template-columns:repeat(4,759px);grid-template-rows:720px 640px 504px;
    grid-template-areas:"hero hero world world" "symbol use1 use2 use3" "palette palette type type"}
  .tile{position:relative;overflow:hidden}
  .hero{grid-area:hero;display:grid;place-items:center}
  .world{grid-area:world;padding:64px 70px}
  .world-line{position:relative;letter-spacing:-0.025em;text-wrap:balance}
  .symbol{grid-area:symbol;display:grid;place-items:center;padding-bottom:96px}
  .meaning{position:absolute;left:44px;right:44px;bottom:40px;text-wrap:balance}
  .use .stage{position:absolute;left:50%;top:50%;width:759px;height:640px;margin:-320px 0 0 -379.5px}
  .palette{grid-area:palette;display:flex}
  .strip{position:relative;min-width:0;padding:40px 36px;display:flex;flex-direction:column;justify-content:space-between}
  .c-name{font-weight:500;font-size:56px;line-height:1;letter-spacing:-0.02em}
  .c-meta{display:flex;flex-direction:column;gap:6px;font-size:28px;font-weight:500}
  .c-meta b{font-size:56px;font-weight:500;letter-spacing:-0.02em;line-height:1}
  .strip.slim{padding:36px 0;align-items:center}
  .strip.slim .c-name{writing-mode:vertical-rl;font-size:40px;white-space:nowrap}
  .strip.slim .c-meta{align-items:center}
  .strip.slim .c-meta b{font-size:34px}
  .strip.slim .c-meta span{display:none}
  .type{grid-area:type;display:flex;align-items:stretch;padding:46px 60px 46px;gap:56px}
  .aa{font-weight:500;font-size:330px;line-height:.86;letter-spacing:-0.04em;align-self:center;flex:none}
  .type-right{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;padding:8px 0}
  .t-big{font-weight:500;line-height:1.08;letter-spacing:-0.02em;text-wrap:pretty}
  .t-foot{display:flex;flex-direction:column;gap:6px;font-size:27px;font-weight:500}
  .t-foot b{font-weight:500;font-size:32px}`;

  return `<!doctype html><html lang="${esc(spec.business.locale)}"><head><meta charset="utf-8"><style>${css}</style></head><body>
  <div class="board">
    ${heroTile(k)}
    ${worldTile(k)}
    ${symbolTile(k)}
    ${kinds.map((kind, i) => useTile(k, kind, useBgs[i], i).replace('class="tile use"', `class="tile use" data-use="${kind}"`).replace('style="', `style="grid-area:use${i + 1};`)).join('\n')}
    ${paletteTile(k)}
    ${typeTile(k, names)}
  </div></body></html>`;
}

// spec → <outDir>/board.png (3200×2000). Returns the absolute path.
// The shared browser stays open for the next render; call closeBrowser() when done.
export async function renderBoard(input, outDir, opts = {}) {
  const spec = parseSpec(input);
  const dir = path.resolve(outDir ?? brandDir(spec.slug));
  const html = await boardHtml(spec, opts);
  const png = await htmlToPng(html, { w: BOARD_W, h: BOARD_H, scale: 1 });
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, 'board.png');
  await writeFile(file, png);
  return file;
}

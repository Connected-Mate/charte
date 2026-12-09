(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- language (FR in the page, EN here) ---------- */
  const EN = {
    title: 'Charte — Make Claude brand like a real design studio',
    desc: 'Charte installs into Claude and builds a brand identity with a method: brand board, 15-page brand book, logo files, colours and fonts.',
    tag: 'Make Claude brand<br>like a real<br>design studio',
    fanAria: 'Brand boards made with Charte',
    lede: 'Describe your business. Charte builds your brand with a method: the board, the brand book, the logo files.',
    cta: 'Install Charte',
    fanNote: 'The first example brands are being made.',
    pbTitle: 'The same brand, every time.',
    pbText: 'Ask an AI for a brand and you get one of these four. Charte spots them and starts over.',
    d1: 'The artisan', d1s: 'Cream, terracotta, a serif name, a small line icon.',
    d2: 'The startup', d2s: 'Purple-to-blue gradient, round lowercase name, a blob.',
    d3: 'The monogram', d3s: 'One letter in a circle. Nothing else.',
    d4: 'The luxury', d4s: 'Black, gold, thin capitals spaced far apart.',
    howTitle: 'Five steps, like a studio.',
    s1q: '“The only bike shop that <mark>fixes it over your coffee</mark>.”',
    s1: 'Sentence first', s1s: 'What only you can say.',
    s2q: '“an open door”',
    s2: 'A symbol you can say', s2s: 'One idea, said out loud.',
    s3: 'A colour nobody owns', s3s: 'The one no one near you uses.',
    s4: 'No default brand', s4s: 'Too close to one of the four: start again.',
    s5q: '“I see a door.”',
    s5: 'Blind test', s5s: 'Fresh eyes say what they see.',
    vsTitle: 'Same bakery. Same request.',
    vsText: '“Make a brand identity for Tidewater, a sourdough bakery on the harbour in Margate.” The article’s request, run again for real.',
    vsAlone: 'Claude alone',
    vsA1: 'A serif name, like everyone', vsA2: 'Cream and terracotta: the “artisan” default', vsA3: 'A loaf-and-waves icon: the first idea anyone has', vsA4: 'A made-up menu with made-up prices',
    vsAloneSay: 'Not ugly. Just every choice left on the default: swap the name for any other bakery by the sea and nobody would notice.',
    vsWith: 'Claude with Charte',
    vsWithSay: 'Every choice starts from a fact only this bakery can say.',
    vsB1: 'The sentence first: “Twice a day, like the tide.”', vsB2: 'Sea green: no bakery in Margate has it', vsB3: 'A loaf sliced and shifted: the 6 am bake and the 3 pm bake', vsB4: 'Only the bakery’s real facts',
    vsSrc: 'Both are in the repo: <a href="https://github.com/Connected-Mate/charte/tree/main/examples/plain-claude" rel="noopener">Claude alone’s answer</a>, <a href="https://github.com/Connected-Mate/charte/tree/main/examples/tidewater" rel="noopener">the brand made with Charte</a>.',
    bkTitle: 'A real brand, piece by piece.',
    bkText: 'A brand isn’t a logo: it’s the rules that make a bag, a sign and an app look like they came from one place. Here is every piece, as Charte made it.',
    bkTabs: 'Pick an example brand',
    c1: 'The idea, in one sentence', c1s: 'Written before anything is drawn, from your facts only. Swap in a competitor’s name: if the sentence is still true, start again.',
    c2: 'The symbol', c2s: 'One idea you can say out loud. Drawn on a grid, checked down to 16 pixels.',
    c3: 'The name', c3s: 'A real open-licence font, then one letter redrawn so the word is yours. Left: the font as it comes. Right: redrawn.',
    c4: 'The colour nobody owns', c4s: 'The competitors’ colours are measured and placed on the wheel. The brand takes the free space, then each colour gets its share.',
    c5: 'The type', c5s: 'One to speak, one to explain. Each has its job and its sizes.',
    c6: 'The brand world', c6s: 'What lives around the logo: grainy gradients, patterns made from the symbol, photos printed in the brand’s colours.',
    c7: 'On real things', c7s: 'The bag, the sign, the app: the same brand everywhere, with your real lines.',
    c8: 'The blind test', c8s: 'An agent that knows nothing about the business sees only the board. If it can’t find the sentence, the brand isn’t on the page yet.',
    factsFrom: 'From these facts', meaningSay: 'Said out loud:', fontsAre: 'Display: {d}. Text: {t}.',
    bQ: 'Question', bSaid: 'What a stranger said', bAgainst: 'Against the sentence', bFirst: 'First round', bChanged: 'What changed', bOpen: 'Still open',
    getTitle: 'And every file.',
    g1: 'The board', g1s: 'The whole brand in one image.',
    g2: 'The brand book', g2s: '15 pages, as a PDF.',
    g3: 'The logo files', g3s: 'Vector: sharp at any size.',
    g4: 'Colours and fonts for your site', g4s: 'Ready to paste into code.',
    phTitle: 'Your photos, in your colours.',
    phText: 'Bring your own pictures. Charte prints them in your brand colours.',
    before: 'Before', after: 'After', baAria: 'Compare the photo before and after',
    phPick: 'Pick a print.', phUse: 'Then on your brand.',
    phUseAria: 'The printed photo on the brand board: poster, sign, card.',
    duotone: 'Two inks', tritone: 'Three inks', blocks: 'Colour blocks', riso: 'Riso grain', screenprint: 'Screen print',
    inTitle: 'Install',
    inText: 'Paste this line into your terminal, or hand it to Claude Code. Charte then runs on your computer, inside Claude.',
    copy: 'Copy', copied: 'Copied',
    inNext: 'Then type <kbd>/brand</kbd> in Claude.',
    credit: 'Method from Tobi’s article, <a href="https://x.com/tobiadonadon_/status/2130422173474943441" rel="noopener">“How to Make Claude Brand Like a Real Designer”</a>.',
    by: 'A <a href="https://connectedmate.com" rel="noopener">Connected Mate</a> project.',
  };
  const FR = { factsFrom: 'Tirée de ces faits', meaningSay: 'À voix haute :', fontsAre: 'Titres : {d}. Texte : {t}.', bQ: 'Question', bSaid: 'Ce qu’un inconnu a dit', bAgainst: 'Face à la phrase', bFirst: 'Premier essai', bChanged: 'Ce qui a changé', bOpen: 'Reste à faire', copied: 'Copié', duotone: 'Deux encres', tritone: 'Trois encres', blocks: 'Blocs de couleur', riso: 'Grain riso', screenprint: 'Sérigraphie' };
  $$('[data-i18n]').forEach((el) => { FR[el.dataset.i18n] = el.innerHTML; });
  $$('[data-i18n-aria]').forEach((el) => { FR[el.dataset.i18nAria] = el.getAttribute('aria-label'); });
  $$('[data-i18n-content]').forEach((el) => { FR[el.dataset.i18nContent] = el.getAttribute('content'); });
  const dict = { fr: FR, en: EN };
  let lang = 'fr';

  function setLang(next, remember) {
    lang = next === 'en' ? 'en' : 'fr';
    const d = dict[lang];
    document.documentElement.lang = lang;
    $$('[data-i18n]').forEach((el) => { if (d[el.dataset.i18n] != null) el.innerHTML = d[el.dataset.i18n]; });
    $$('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', d[el.dataset.i18nAria]));
    $$('[data-i18n-content]').forEach((el) => el.setAttribute('content', d[el.dataset.i18nContent]));
    $$('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    if (remember) {
      try { localStorage.setItem('charte-lang', lang); } catch {}
      const url = new URL(location.href);
      if (lang === 'en') url.searchParams.set('lang', 'en'); else url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
  }
  let saved = null;
  try { saved = localStorage.getItem('charte-lang'); } catch {}
  const asked = new URLSearchParams(location.search).get('lang');
  const first = asked || saved || ((navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en');
  if (first !== 'fr') setLang(first, false);
  $$('.lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

  /* ---------- real examples made by Charte ---------- */
  const data = window.CHARTE_EXAMPLES || { brands: [] };
  const brands = data.brands || [];
  const img = (item, alt) => {
    const el = new Image();
    el.src = item.src; el.alt = alt || '';
    if (item.w && item.h) { el.width = item.w; el.height = item.h; }
    return el;
  };
  const put = (holder, item, alt, keepRatio) => {
    if (!holder || !item) return;
    const el = img(item, alt);
    el.addEventListener('load', () => {
      holder.replaceChildren(el);
      if (keepRatio && item.w && item.h) holder.style.aspectRatio = `${item.w} / ${item.h}`;
    }, { once: true });
  };

  if (brands.length) {
    // Fan: boards on the big cards, book pages on the others.
    const pool = brands.map((b) => b.board);
    for (const n of [0, 2, 7, 10, 12, 5, 3, 9]) {
      for (const b of brands) if (b.pages[n] && pool.length < 6) pool.push(b.pages[n]);
    }
    ['.c5', '.c1', '.c2', '.c4', '.c3', '.c6'].forEach((sel, i) => {
      if (pool[i]) put($(`${sel} .in`), pool[i], '', true);
    });
    $('#fan-note').hidden = true;

    const b0 = brands[0];
    put($('#get-board'), b0.board, b0.name, true);
    const pg = b0.pages;
    if (pg.length) {
      const pick = [pg[2] || pg[0], pg[1] || pg[0], pg[0]];
      $$('#get-book .pg').forEach((holder, i) => put(holder, pick[i], ''));
      const r = pg[0];
      if (r.w && r.h) $('#get-book').style.aspectRatio = `${r.w} / ${r.h}`;
    }
  }


  /* ---------- Claude alone vs Claude with Charte ---------- */
  const tide = brands.find((b) => b.slug === 'tidewater');
  if (data.plain) put($('#vs-plain .scroll'), data.plain, 'Tidewater, Claude alone');
  if (tide) put($('#vs-charte'), tide.board, 'Tidewater, Claude with Charte', true);
  if (!data.plain || !tide) $('#comparaison').hidden = true;

  /* ---------- the brand, piece by piece ---------- */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ORDER = ['tidewater', 'nocturne', 'estran', 'coupure'];
  const tabsBrands = brands.filter((b) => b.shots).sort((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug));
  let shownBrand = null;
  const fontName = (id) => String(id).split('-').map((w) => w === 'dm' || w === 'ibm' ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(' ');
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  function fill(b) {
    shownBrand = b;
    const accent = (b.palette || []).find((c) => c.role === 'primary')?.hex;
    const paper = (b.palette || []).find((c) => c.role === 'paper')?.hex;
    const ink = (b.palette || []).find((c) => c.role === 'ink')?.hex;
    const idea = $('#ch-idea');
    idea.style.setProperty('--b-bg', accent || 'var(--indigo)');
    idea.style.setProperty('--b-fg', paper || '#fff');
    idea.style.setProperty('--b-ink', ink || 'var(--ink)');
    $('.idea-line', idea).textContent = b.sentence || '';
    const facts = $('.idea-facts', idea);
    facts.replaceChildren(el('li', 'lbl', dict[lang].factsFrom), ...(b.facts || []).slice(0, 4).map((f) => el('li', null, f)));
    $('#ch-meaning').textContent = b.meaning ? `${dict[lang].meaningSay} “${b.meaning}”` : '';
    const sw = (h) => { const s2 = $(h); s2.replaceChildren(); return s2; };
    for (const id of ['symbol', 'wordmark', 'colour']) { const h = sw(`#ch-${id}`); if (b.shots[id]) { h.style.aspectRatio = `${b.shots[id].w} / ${b.shots[id].h}`; h.append(img(b.shots[id], '')); } }
    const shares = sw('#ch-shares');
    (b.palette || []).filter((c) => c.share).forEach((c) => {
      const seg = el('span', 'sh'); seg.style.flexGrow = c.share; seg.style.background = c.hex;
      const light = (() => { const n = parseInt(c.hex.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 150; })();
      seg.style.color = light ? '#1D1D52' : '#fff';
      seg.append(el('b', null, c.name), el('i', null, `${c.share}%`)); shares.append(seg);
    });
    const f = b.fonts || {};
    $('#ch-fonts').textContent = f.display ? dict[lang].fontsAre.replace('{d}', fontName(f.display)).replace('{t}', fontName(f.text || f.display)) : '';
    const page = (n) => b.pages[n - 1];
    const t = sw('#ch-type'); if (page(10)) { t.style.aspectRatio = `${page(10).w} / ${page(10).h}`; t.append(img(page(10), '')); }
    const w = sw('#ch-world'); const wt = (b.use || []).find((u) => u.id === 'world') || page(11);
    if (wt) { w.style.aspectRatio = `${wt.w} / ${wt.h}`; w.append(img(wt, '')); }
    const u = sw('#ch-use');
    (b.use || []).filter((x) => x.id !== 'world').forEach((x) => { const fr = el('span', 'use'); fr.style.setProperty('--ar', (x.w / x.h).toFixed(3)); fr.append(img(x, '')); u.append(fr); });
    const bl = sw('#ch-blind');
    const B = b.blind;
    if (B) {
      if (B.first) {
        const r1 = el('div', 'b-first');
        r1.append(el('span', 'lbl', dict[lang].bFirst), el('p', 'b-title', cap(B.first.title)));
        B.first.quotes.slice(0, 1).forEach((q) => r1.append(el('blockquote', null, `“${q}”`)));
        if (B.first.changed) r1.append(el('span', 'lbl', dict[lang].bChanged), el('p', 'b-changed', cap(B.first.changed)));
        bl.append(r1);
      }
      const tbl = el('div', 'b-rows');
      const head = el('div', 'b-row head'); head.append(el('span', null, dict[lang].bQ), el('span', null, dict[lang].bSaid), el('span', null, dict[lang].bAgainst)); tbl.append(head);
      B.rows.forEach((r) => { const row = el('div', 'b-row'); row.append(el('b', null, r.q), el('span', null, r.said), el('span', 'ok', r.against)); tbl.append(row); });
      bl.append(tbl);
      if (B.open?.length) { const o = el('div', 'b-open'); o.append(el('span', 'lbl', dict[lang].bOpen)); const ul = el('ul'); B.open.forEach((x) => ul.append(el('li', null, x))); o.append(ul); bl.append(o); }
    }
    $$('#bk-tabs button').forEach((x) => { const on = x.dataset.slug === b.slug; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
  }
  const tabs = $('#bk-tabs');
  tabsBrands.forEach((b) => {
    const btn = el('button', 'tab'); btn.type = 'button'; btn.setAttribute('role', 'tab'); btn.dataset.slug = b.slug;
    const sym = (b.use || [])[0];
    btn.append(el('span', 'tab-dot'), el('span', null, b.name));
    const pr = (b.palette || []).find((c) => c.role === 'primary'); if (pr) btn.style.setProperty('--dot', pr.hex);
    btn.addEventListener('click', () => fill(b));
    btn.addEventListener('keydown', (e) => {
      const i = tabsBrands.indexOf(b); const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
      if (n == null) return; const next = tabsBrands[(n + tabsBrands.length) % tabsBrands.length]; fill(next); $(`#bk-tabs [data-slug="${next.slug}"]`).focus();
    });
    tabs.append(btn);
  });
  if (tabsBrands.length) fill(tabsBrands[0]); else $('#marque').hidden = true;
  $$('.lang button').forEach((x) => x.addEventListener('click', () => shownBrand && fill(shownBrand)));

  /* ---------- before / after, and the print treatments ---------- */
  const ba = $('#ba');
  const range = $('#ba-range');
  const say = () => range.setAttribute('aria-valuetext', `${100 - range.value} % ${dict[lang].after.toLowerCase()}`);
  const move = () => { ba.classList.add('touched'); ba.style.setProperty('--pos', `${range.value}%`); say(); };
  range.addEventListener('input', move);
  range.addEventListener('pointerdown', move);
  say();
  $$('.lang button').forEach((b) => b.addEventListener('click', say));

  const shown = brands.find((b) => b.slug === data.photoFrom && b.photo);
  if (shown) {
    const ph = shown.photo;
    const after = $('#ba-after');
    put($('#ba-before'), { src: ph.before }, '');
    let current = null;
    const show = (t) => {
      if (current === t.id) return;
      current = t.id;
      const el = img({ src: t.src }, '');
      const swap = () => {
        if (current !== t.id) return;
        el.classList.add('fresh');
        const old = [...after.children];
        after.append(el);
        setTimeout(() => old.forEach((o) => o.remove()), 450);
      };
      if (el.decode) el.decode().then(swap, swap); else el.addEventListener('load', swap, { once: true });
    };

    const row = $('#prints');
    const buttons = ph.treatments.map((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'print';
      const thumb = img({ src: t.thumb }, '');
      thumb.loading = 'lazy'; thumb.width = 360; thumb.height = 225;
      const label = document.createElement('span');
      label.dataset.i18n = t.id;
      label.textContent = dict[lang][t.id] || t.id;
      b.append(thumb, label);
      b.addEventListener('click', () => {
        buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        show(t);
        if (Number(range.value) > 18) { // open the print wide; the slider stays free to drag back
          ba.classList.add('glide'); range.value = 18; move();
          setTimeout(() => ba.classList.remove('glide'), 650);
        }
      });
      row.append(b);
      return b;
    });
    const start = Math.max(0, ph.treatments.findIndex((t) => t.id === ph.chosen));
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === start)));
    show(ph.treatments[start]);
    $('#ph-prints').hidden = buttons.length < 2;

    const uses = $('#uses');
    (ph.use || []).forEach((u) => {
      const f = document.createElement('span');
      f.className = 'use'; f.style.setProperty('--ar', (u.w / u.h).toFixed(3));
      const el = img(u, ''); el.loading = 'lazy';
      f.append(el); uses.append(f);
    });
    $('#ph-use').hidden = !uses.children.length;
  }

  /* ---------- copy the install line ---------- */
  const copyBtn = $('#copy');
  let timer;
  copyBtn.addEventListener('click', async () => {
    const text = $('#cmd').textContent.trim();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const sel = getSelection(); const r = document.createRange();
      r.selectNodeContents($('#cmd')); sel.removeAllRanges(); sel.addRange(r);
      try { ok = document.execCommand('copy'); } catch {}
    }
    if (!ok) return; // the line stays selected so it can be copied by hand
    copyBtn.classList.add('ok');
    copyBtn.textContent = dict[lang].copied;
    $('#copy-status').textContent = dict[lang].copied;
    clearTimeout(timer);
    timer = setTimeout(() => { copyBtn.classList.remove('ok'); copyBtn.textContent = dict[lang].copy; $('#copy-status').textContent = ''; }, 1800);
  });

  /* ---------- scroll reveals ---------- */
  const items = $$('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--i', i);
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
})();

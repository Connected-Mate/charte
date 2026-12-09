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
    getTitle: 'What you get.',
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
  const FR = { copied: 'Copié', duotone: 'Deux encres', tritone: 'Trois encres', blocks: 'Blocs de couleur', riso: 'Grain riso', screenprint: 'Sérigraphie' };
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

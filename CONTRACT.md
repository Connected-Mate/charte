# Charte — how the parts fit (read before touching anything)

Charte = an MCP server + a `/brand` skill + a website. Source idea: the article "How to Make Claude Brand
Like a Real Designer" (Tobi, X, 8 Dec 2026). Local reference images in `.refs/` (never committed, never shipped:
they belong to other studios — use them to understand the bar, never copy them).

## The method the tools enforce
1. Sentence first: what only this business can say, from facts given only.
2. Symbol means one thing you can say out loud.
3. Colour nobody nearby owns: measure competitors' colours, take the free space.
4. Avoid the 4 default brands: artisan (cream, terracotta, serif name, line icon), startup (purple→blue gradient,
   lowercase rounded name, blob), monogram (one letter in a circle), luxury (black, gold, thin spaced caps).
   Sharing 3 features with one = go back to the sentence.
5. Blind test: a fresh agent sees only the board and says what it sees.
Everything is drawn in code (no image model): logos are real vector files.

## Shared pieces
- `src/spec.js` — the BrandSpec (zod). Single source of truth. Change it only by adding optional fields.
- `src/server.js` — loads every `src/tools/*.js` (`export const tools = [{name, description, inputSchema, handler}]`).
- Output folder of a brand: `~/Documents/Charte/<slug>/` (or `CHARTE_OUT` env) with:
  `spec.json`, `logo/{symbol,wordmark,lockup-horizontal,lockup-stacked}.{svg,png}` (+ `-inverse` variants),
  `favicon-16.png`, `tokens.css`, `tokens.json`, `world/*.png`, `board.png`, `book.pdf`, `book/page-XX.png`.
- Fonts: `fonts/<id>/<file>.ttf` + `fonts/catalog.json` ({id, family, licence:"OFL-1.1", weights, style:"serif|sans|mono|display", source url}).
- Rendering HTML → PNG/PDF: `src/render/browser.js` (playwright-core 1.65.2, headless chromium 1255 already installed
  in ~/Library/Caches/ms-playwright — never download browsers, never open a visible window).

## Owners (one agent per path, commit only your paths: `git commit -- <paths>`)
| Path | Part |
|---|---|
| src/lib/colour.js, src/tools/colour.js | colour engine |
| src/lib/geometry.js, src/tools/symbol.js | symbol drawing |
| src/lib/wordmark.js, src/tools/wordmark.js, fonts/ | fonts + wordmark |
| src/lib/world.js, src/tools/world.js | brand world (gradients+grain, patterns, owner photos in brand colours) |
| src/render/browser.js, src/render/board.js, src/tools/board.js | brand board |
| src/render/book.js, src/tools/book.js | 15-page brand book PDF |
| src/lib/checks.js, src/tools/checks.js, src/tools/start.js, src/tools/blind.js | method, checks, default-brand detector, blind test |
| src/lib/export.js, src/tools/export.js, install.sh, skill/, README.md | export, install into Claude, skill |
| site/ | website (FR + EN) |
| examples/, scripts/build-examples.js | 3 real brands made end-to-end with the MCP |

## Function signatures (build against these; if a module isn't there yet, import it anyway and test with your own stub)
- `colour.js`: `analyseCompetitors(hexes[]) → {hues:[{h,count}], gaps:[{from,to,width}]}`,
  `proposePalettes({competitors, mood?, count=3}) → [{palette: Colour[], why}]`, `contrast(a,b) → ratio`.
- `geometry.js`: `symbolToSvg(spec, {size=512, colour?:hex, background?:hex}) → svgString` (subtract = mask),
  `svgToPng(svg, size) → Buffer` (sharp).
- `wordmark.js`: `listFonts() → catalog[]`, `wordmarkToSvg(spec, {colour?}) → {svg, width, height}` (text as real paths via opentype.js, tweak applied),
  `lockupSvg(spec, {layout:'horizontal'|'stacked', colour?, background?}) → svg`.
- `world.js`: `gradientPng(spec, {w,h}) → Buffer`, `patternSvg(spec, {w,h}) → svg`, `treatImage(spec, imgPath, {w,h}) → Buffer`.
- `browser.js`: `htmlToPng(html, {w,h}) → Buffer`, `htmlToPdf(html, {w,h}) → Buffer`, `closeBrowser()`.
- `board.js`: `renderBoard(spec, outDir) → path` (one image: logo, symbol, brand world, brand in use, palette).
- `book.js`: `renderBook(spec, outDir) → {pdf, pages[]}` (15 pages: cover, idea, logo, construction, clear space & min size,
  misuse, symbol meaning, colour, colour proportions & contrast, type, brand world, imagery, applications ×2, contact/close).
- `checks.js`: `checkBrand(spec) → {pass, items:[{id, ok, detail}]}` (contrast pairs, favicon 16px legible, font licence OFL,
  default-brand score per archetype with matched features).
- `export.js`: `exportBrand(spec, outDir?) → {dir, files[]}` writes everything listed above + tokens.
Tool results that produce visuals return the PNG as MCP `image` content (base64) so Claude looks at it, plus the file path.

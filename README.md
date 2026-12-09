# Charte

Make Claude brand like a real design studio. Charte is an MCP server and a `/brand` skill: Claude writes the idea in one sentence, measures the colours your competitors already own, draws the logo in code, and tests the result on a fresh pair of eyes.

No image model: every logo is a real vector file.

## What it makes

- **Brand board** — one image: logo, symbol, brand world, brand in use, palette.
- **Brand book** — a 15-page PDF: idea, logo, construction, clear space, misuse, colour, type, imagery, applications.
- **Logo files** — symbol, wordmark, horizontal and stacked lockups, inverse variants, in SVG and PNG; favicons.
- **Tokens** — `tokens.css` and `tokens.json`: colours, font families, type scale.

All of it lands in one folder, `~/Documents/Charte/<brand>/` (or `$CHARTE_OUT/<brand>/`).

## Install

```bash
git clone https://github.com/Connected-Mate/charte.git && cd charte && ./install.sh
```

Needs Node.js 20+ and Claude Code. Restart Claude Code, then type `/brand` and describe your business.
Prefer to let your agent do it? See [AGENT-INSTALL.md](AGENT-INSTALL.md).

## The method

1. Sentence first: what only this business can say.
2. The symbol means one thing you can say out loud.
3. A colour nobody nearby owns.
4. Avoid the four default brands: artisan, startup, monogram, luxury.
5. Blind test: a fresh agent sees only the board and says what it sees.

Aim for specific, not strange.

## Credits

Method inspired by Tobi's article "How to Make Claude Brand Like a Real Designer" ([x.com/tobiadonadon_/status/2130422173474943441](https://x.com/tobiadonadon_/status/2130422173474943441)).

Fonts are open source (OFL-1.1), listed in `fonts/catalog.json`.

## Licence

MIT — Connected Mate.

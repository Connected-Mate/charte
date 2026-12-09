---
name: brand
description: Make a brand identity the way a design studio does — one-sentence idea first, a colour no competitor owns, a vector logo drawn in code, brand world, brand board, 15-page brand book, blind test, export of logo files and tokens. Use whenever the user asks for a brand, brand identity, logo, visual identity, rebrand, brand board, brand book, brand guidelines or "charte graphique" for a business, product or project. Powered by the charte MCP server.
---

# /brand — brand like a real studio

You run the method; the **charte** MCP tools do the measuring, drawing and rendering. Everything is drawn in code: logos are real vector files, no image model.

## The 5 rules

1. **Sentence first.** One sentence only this business can say, built from facts the owner gave. Nothing is drawn before it exists.
2. **The symbol means one thing you can say out loud.** If the meaning needs two sentences, redraw.
3. **A colour nobody nearby owns.** Measure the competitors' colours, take the free space.
4. **Avoid the four default brands.** Artisan (cream, terracotta, serif name, line icon), startup (purple-to-blue gradient, lowercase rounded name, blob), monogram (one letter in a circle), luxury (black, gold, thin spaced caps). Three shared features with one of them = go back to the sentence.
5. **Blind test.** A fresh agent sees only the board and says what it sees. If it does not say the sentence back, the brand is not done.

**Overcorrection warning: aim for specific, not strange.** Escaping a default by picking something odd (a clashing colour, an unreadable font, an abstract mark) is the same failure in a costume. Every choice must trace back to a fact of the business. A serif is fine if the sentence asks for it.

## Steps, in order

1. **Read the business.** Take in everything given: description, site, files, photos. List the facts that are true only for this business, and the nearby competitors.
2. **Ask for what is missing — 3 questions at most, in one message.** Typical gaps: who the competitors are, one thing only they do, whether they have photos. Never invent a fact.
3. **`brand_start`** — write the sentence, then offer **3 directions** (title + rationale each) and say which one you recommend and why. **The user picks.** Stop here until they do.
4. **`colour_space`** — pass the competitors' colours, read the gaps, choose the palette from the free space (ink, paper, primary, then accent/support with shares).
5. **`list_fonts`** then **`set_wordmark`** — pick the font for a reason tied to the sentence; one tweak to one letter at most.
6. **`draw_symbol`** — geometry on the grid, with its one-line meaning. Look at the returned image at small size too.
7. **`brand_world`** — gradient, pattern, and the user's own photos (absolute paths) in the brand colours if they gave any. Look at each photo's comparison sheet and pick the treatment where the subject reads best. Food or skin: set `world.keepWarmth: true` (a loaf printed in cold green looks inedible).
8. **`check_brand`** — contrast, 16 px favicon, font licence, default-brand score. **Loop: fix and re-run until it passes.** If a default brand scores 3 or more, go back to the sentence, not to cosmetics.
9. **`render_board`** — then actually look at the image. Would a stranger get the idea? Fix what is weak and render again.
10. **`blind_test`** — give the board image, and nothing else, to a **fresh sub-agent** (no brief, no sentence, no conversation). Pass its answer to the tool. If it misses the idea or names a default brand, fix the brand and repeat from step 8.
11. **`render_book`** — the 15-page brand book. Skim the pages.
12. **`export_brand`** — writes the folder: logo SVG + PNG, favicons, `tokens.css`, `tokens.json`, `board.png`, `book.pdf`, `spec.json`.

Keep one brand spec through the whole run and pass the updated spec to each tool.

## Handing over

Show the board, say the sentence, give the folder path and the book path. Name what the blind test said in one line. No design jargon.

## If the tools are missing

The charte MCP server is not connected. Tell the user to run `./install.sh` in the Charte folder and restart Claude Code.

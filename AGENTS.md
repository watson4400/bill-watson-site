# Notes for coding agents

Read `README.md` first: it has the commands and the file map. This file is the rules that are easy to break.

## Commands

- `npm run build` writes `dist/index.html`. No install needed.
- `npm test` is the acceptance check. Run it before you finish any change to `src/`. It needs `npm install` and `npx playwright install chromium` once; set `CHROME_PATH` to reuse an installed Chrome.
- Never edit `dist/` or `release/`. They are build output and are not committed.

## Rules

1. **One file out.** The built site is a single self-contained `index.html`. Do not add runtime dependencies, bundlers, frameworks, image files for the artwork, or network requests. The only outside load is the Google Fonts stylesheet.
2. **Content is HTML.** Words live in `src/page.html` inside `<main>`, as real elements, so the page reads without JavaScript. Do not move content into script.
3. **Script order matters.** `build.mjs` joins the files in `ORDER`. Everything shares one scope; a file may only use what an earlier file defines at load time.
4. **Flat inks only.** Every shape is one opaque ink from `INK` (`src/art.js`), coloured by `PALETTE` (`src/app.js`) for four times of day. No gradients, no blur, no see-through tints: shade, reflections and the load wipes are hard-edged cut-outs. A new ink needs an entry in both, and `INK_COUNT` raised.
5. **Growth must be exact.** `growTree` in `src/art.js` uses only `+ - * /` and `Math.sqrt` on its decision path, so every browser grows the identical tree from the same `SEED`. Do not introduce `Math.sin`, `Math.pow`, `Math.hypot` or `Math.random` there. Use `rng(seed)` for randomness everywhere.
6. **Words stay in open sky.** `measureLayout` in `src/app.js` scales each text block (`--fit`) so it clears the ground, the bright horizon band and anything pale behind it (`skyline`). If you add tall or pale things to a scene, run the tests: they photograph the artwork under each text block.
7. **Parallax is baked.** `Mesh.plane(par)` and `Mesh.row(row)` scale and drop a shape for its depth when it is written. Give positions as if on the path; do not pre-scale them.
8. **Respect the reader.** Keep `prefers-reduced-motion`, the still page shown without JavaScript or WebGL (`html:is(.no-gl, :not(.js))`), the print and forced-colours styles, keyboard focus rings and finger-sized tap targets (44px) working. The tests cover motion, the still page, focus and tap targets.
9. **The policy is strict.** `build.mjs` writes a Content-Security-Policy that allows only the page's own inline `<script>` and `<style>` blocks (by hash) and Google Fonts. In `src/page.html` never use `style=""` attributes or `on...=""` handlers, and in script never add `<style>`/`<script>` elements, call `fetch`, or load an image: the browser will refuse them. Setting `element.style.x` from script is fine. Do not add `unsafe-inline` or any other host to the policy; `npm test` fails if you do.

## Where to make common changes

| To change | Edit |
| --- | --- |
| Text, links, section order | `src/page.html` |
| Colours at a time of day | `PALETTE` in `src/app.js` |
| What stands in a scene | `buildWorld` in `src/scenes.js` |
| A tree's shape | `GREAT_TREE`, `PINE`, `YOUNG_TREE` in `src/scenes.js` |
| Wind strength | the `sway` values in the tree specs; `stiff` in `src/art.js` and `src/props.js` |
| Scroll pacing | `progress` in `src/app.js`; section heights in `src/page.html` |
| The share picture | `npm run og` after changing the art |

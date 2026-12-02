# Bill Watson

A personal site that is one page and one file: a screen-print landscape drawn in code, walked from morning to night as you scroll.

Nothing in the artwork is an image. The trees, water, light and wind are generated in the browser from the source in `src/`.

## Commands

The first three need only [Node](https://nodejs.org) 18 or newer. There is nothing to install.

| Command | What it does |
| --- | --- |
| `npm run dev` | Preview at http://localhost:4173. The site is rebuilt on every page load: edit, save, refresh. |
| `npm run build` | Writes the finished site to `dist/index.html`. |
| `npm run package` | Builds, then writes `release/site.zip`, ready to upload to any web host. |
| `npm test` | Checks the built site in a headless browser at 17 screen sizes. Needs a one-time `npm install` and `npx playwright install chromium`. |
| `npm run og` | Redraws `public/og.jpg`, the picture shown when the link is shared. Same one-time install. |

## Change the words

All content is plain HTML in [`src/page.html`](src/page.html), inside `<main>`: the name, the Expertise list, the About paragraph and the Contact links. The page title, description and search-engine data are in the `<head>` of the same file.

Long text is handled for you: each block's type is scaled so the words stay in open sky, clear of the artwork.

## How the site goes live

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds the site and publishes it to GitHub Pages.

One-time setup: in the repository, open **Settings > Pages** and, under **Build and deployment**, set **Source** to **GitHub Actions**.

### Getting these files onto GitHub

With git: `git init -b main`, add the repository as `origin`, commit, and push.

Through the GitHub website: open the repository, choose **Add file > Upload files**, and drag in everything inside this folder. The folder named `.github` has to come along, because it holds the deploy workflow. It is hidden by default: on a Mac press Cmd + Shift + . in Finder to show it; on Windows turn on **Hidden items** in File Explorer's View menu.

## Put it on your own domain

**On GitHub Pages.** In **Settings > Pages**, enter the domain under **Custom domain** first, then add the DNS records for it at your registrar, in that order. The next deploy picks up the new address by itself. The records to add are in [GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

**On any other host.** Package the site for the address and upload what is in the zip to the root of the site:

```
npm run package -- --url=https://your-domain.com
```

The address is used for the canonical link and the link-preview picture. Without `--url` the package still works anywhere; it only leaves those two tags out.

**Without a computer.** In GitHub, open **Actions > Deploy site > Run workflow**, enter the address, and run it. `site.zip` is attached to that run when it finishes. Every normal deploy attaches one too, built for the Pages address.

## What is where

| Path | What it is |
| --- | --- |
| `src/page.html` | The page: content, styles, and the place the script is joined in. |
| `src/scenes.js` | The four scenes and what stands in each. `SEED` redraws every tree, ridge and blade. |
| `src/art.js`, `src/props.js` | How things are drawn: trees, grass, mountains, the bridge, the house. |
| `src/actors.js` | What moves every frame: the walker, petals, sun, moon, birds, fireflies. |
| `src/engine.js` | The WebGL renderer: flat inks, wind, plate registration, paper grain. |
| `src/app.js` | Scrolling, time of day, the ink colours (`PALETTE`), layout, load sequence. |
| `src/core.js` | Maths, seeded randomness, colour, and the mesh every shape is written into. |
| `build.mjs` | Joins `src/` into `dist/index.html`, writes its Content-Security-Policy, and copies `public/` beside it. |
| `scripts/` | Preview server, packager, share-image renderer. |
| `public/` | Files copied to the site as they are. Holds `og.jpg`. |
| `test/` | The browser checks. |

## Good to know

- The built site is a single HTML file. The only thing it loads from elsewhere is the typeface, from Google Fonts, with fallbacks if that fails.
- With JavaScript or WebGL unavailable the page is a short still print of the same words. It also prints cleanly on one sheet.
- The page carries a strict Content-Security-Policy, written by the build: only its own code and the typeface may load. See rule 9 in `AGENTS.md` before adding anything that loads or injects.
- The deploy workflow's actions are pinned to exact commits, and `package-lock.json` pins the test browser. Dependabot opens a pull request when either has an update.
- People who ask their device for reduced motion get a still print that changes only as they scroll.
- `window.__print` in the browser console has helpers for holding a frame still: `__print.freeze({ time: 20 })`, `__print.release()`.

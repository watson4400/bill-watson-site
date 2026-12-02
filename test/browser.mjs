// Starts the headless browser used by the tests and the share-image script.
// Needs Playwright:  npm install  &&  npx playwright install chromium
// To use a browser that is already installed, set CHROME_PATH to its executable.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, DIST } from '../build.mjs';

/* WebGL without a GPU, so the artwork renders on any machine and in CI. */
const ARGS = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export async function launch() {
  let chromium;
  try { ({ chromium } = await import('playwright')); } catch {
    console.error('Playwright is not installed. Run:  npm install  &&  npx playwright install chromium');
    process.exit(1);
  }
  const executablePath = process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH) ? process.env.CHROME_PATH : undefined;
  return chromium.launch({ args: process.env.CI || process.getuid?.() === 0 ? [...ARGS, '--no-sandbox'] : ARGS, executablePath });
}

/* Builds the site and returns the address of the built page. */
export function builtPage() {
  build({ quiet: true });
  return pathToFileURL(join(DIST, 'index.html')).href;
}

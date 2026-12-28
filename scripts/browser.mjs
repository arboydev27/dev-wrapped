import { chromium } from 'playwright-core'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function launch(scale = 1) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const page = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: scale });
  page.on('pageerror', e => { console.error('PAGE', e.message); process.exitCode = 1; }); page.on('console', m => m.type() === 'error' && console.error('LOG', m.text()));
  await page.goto(pathToFileURL(root + '/index.html').href + `?render&scale=${scale}`); await page.evaluate(() => FILM.ready);
  return { page, close: () => b.close() };
}

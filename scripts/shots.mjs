// node scripts/shots.mjs <outdir> [scale] [t1,t2,...]   stills of every card, or of given times
import { launch } from './browser.mjs'; import fs from 'node:fs';
const [dir, scale = '1', times] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
const { page, close } = await launch(+scale);
const cards = await page.evaluate(() => FILM.cards); console.log('duration', await page.evaluate(() => FILM.duration));
if (!times) await page.evaluate(() => { FILM.hold = true; });
const list = times ? times.split(',').map(t => [t, +t]) : cards.map((c, i) => [String(i + 1).padStart(2, '0') + '-' + c.id, c.start + c.still]);
for (const [n, t] of list) { await page.evaluate(t => FILM.seek(t), t); await page.screenshot({ path: `${dir}/${n}.png` }); }
await close();

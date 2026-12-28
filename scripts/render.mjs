// node scripts/render.mjs   renders every frame, scores it, writes out/arboy-2026-heat-map.mp4
import { launch } from './browser.mjs'; import { execFileSync as run } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const FPS = 60, WORKERS = 6, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'heat-')), py = process.env.PYTHON || 'python3';
const first = await launch(); const { duration, cards } = await first.page.evaluate(() => ({ duration: FILM.duration, cards: FILM.cards })); await first.close();
fs.writeFileSync('data/cards.json', JSON.stringify(cards)); run(py, ['scripts/soundtrack.py'], { stdio: 'inherit' });
const total = Math.round(duration * FPS); let done = 0;
await Promise.all(Array.from({ length: WORKERS }, async (_, w) => { const { page, close } = await launch();
  for (let i = w; i < total; i += WORKERS) { await page.evaluate(t => FILM.seek(t), i / FPS); await page.screenshot({ path: `${tmp}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 97 }); if (++done % 600 === 0) console.log(done, '/', total); } await close(); }));
run('ffmpeg', ['-v', 'error', '-y', '-framerate', FPS, '-i', `${tmp}/%05d.jpg`, '-i', 'out/soundtrack.wav', '-vf', 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11', '-ar', '48000',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-maxrate', '22M', '-bufsize', '44M', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', 'out/arboy-2026-heat-map.mp4'], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true }); console.log('done', total, 'frames');

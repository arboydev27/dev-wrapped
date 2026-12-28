// Inlines everything into one file you can open, send or host: out/player.html
import fs from 'node:fs';
const r = f => fs.readFileSync(f, 'utf8'), font = fs.readFileSync('src/fonts/anybody-latin-standard-normal.woff2').toString('base64');
let h = r('index.html').replace('<link rel="stylesheet" href="src/style.css">', () => `<style>${r('src/style.css').replace('fonts/anybody-latin-standard-normal.woff2', `data:font/woff2;base64,${font}`)}</style>`);
for (const f of ['data/metrics.js', 'src/heat.js', 'src/film.js']) h = h.replace(`<script src="${f}"></script>`, () => `<script>${r(f)}</script>`);
fs.writeFileSync('out/player.html', h);

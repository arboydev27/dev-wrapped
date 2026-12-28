(() => {
const M = window.METRICS, G = M.github, A = M.agents, C = A.claude_code, Y = M.youtube;
const W = 1080, H = 1350, L = 72, R = W - 72;
const q = new URLSearchParams(location.search);
const heat = createHeat(W, H, +(q.get('scale') || 1));

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, d) => clamp((t - a) / d);
const mix = (a, b, k) => a + (b - a) * k;
const out = k => k >= 1 ? 1 : 1 - 2 ** (-10 * k);
const io = k => k < .5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2;
const back = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const num = n => Math.round(n).toLocaleString('en-US');
const bil = n => (n / 1e9).toFixed(1);
const ln = (...a) => a.map(s => `<span class="ln"><span>${s}</span></span>`).join('');
const cur = '<i class="cur"></i>';
const INK = '#0E0819', PALE = '#FFF2CC', UV = '#3A14D8', MAG = '#D3125F', CORAL = '#FF4322', GOLD = '#FFB21C', ICE = '#BFEEF1', PLUM = '#371A82', PINK = '#FFA7D3';
const IRON = [INK, '#2A0E86', '#8A10B4', '#EE2A5B', '#FF7A1F', '#FFC93B', '#FFFBE6'];
const beat = .5;                                           // 120 BPM: every cut lands on a beat

const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
// lines slide up out of their own baseline while the letters widen
function reveal(el, t, at = 0, { wide = 118, from = 58, stagger = .07, d = .7 } = {}) {
  el._s ??= [...el.querySelectorAll('.ln > span')];
  el._s.forEach((s, i) => { const k = out(seg(t, at + i * stagger, d)); css(s, { transform: `translateY(${(1 - k) * 118}%)`, fontStretch: mix(from, wide, k) + '%' }); });
}
const fade = (el, t, at, d = .4, dy = 24) => { const k = out(seg(t, at, d)); css(el, { opacity: k, transform: `translateY(${(1 - k) * dy}px)` }); };
const blink = (el, t, dur) => { el.style.opacity = FILM.hold ? 0 : t > dur - .55 || (t % 1) < .55 ? 1 : 0; };
// largest size at which one line of text fills a given width
function fit(el, width) { el.style.fontSize = '100px'; const w = el.scrollWidth; const s = 100 * width / w; el.style.fontSize = s + 'px'; return s; }

function shrink(el, width) {
  const kids = [...el.querySelectorAll('.ln > span')], wd = Math.max(...kids.map(k => { k.style.fontStretch = '118%'; return k.offsetWidth; }));
  if (wd > width) el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * width / wd + 'px';
}

// ---------------------------------------------------------------- data prep
const dayList = Object.keys(G.days).sort();
const maxDay = G.best_day[1];
const tokDays = []; for (let d = new Date('2026-09-24T12:00Z'); d <= new Date(M.range[1] + 'T12:00Z'); d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10); tokDays.push([k, A.days[k] || 0]); }
const peakI = tokDays.findIndex(d => d[0] === A.peak[0]);
const total = A.tokens;
const topModel = A.models[0], share = topModel[1] / total;
const perPrompt = Math.round(C.tool_calls / C.prompts);
const nightPct = Math.round(100 * G.night / G.commits);
const oct = G.months[9], before = G.months.slice(0, 9).reduce((a, b) => a + b);   // October against January to September
const longDate = d => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const pretty = { 'claude-opus-5-5': 'Claude Opus 5.5', 'claude-opus-5-6': 'Claude Opus 5.6', 'gpt-6-astra': 'GPT-6 Astra', 'gpt-6.1-sol': 'GPT-6.1 Sol', 'gpt-6-sol': 'GPT-6 Sol', 'claude-fable-5-1': 'Claude Fable 5.1' };
const weekend = Math.round(100 * dayList.reduce((s, d) => s + ([0, 6].includes(new Date(d + 'T12:00Z').getUTCDay()) ? G.days[d] : 0), 0) / G.contributions);

const DIG = { 2: ['11111', '00011', '00011', '11111', '11000', '11000', '11111'], 0: ['11111', '11011', '11011', '11011', '11011', '11011', '11111'], 6: ['11111', '11000', '11000', '11111', '11011', '11011', '11111'] };
function digitCells(s, x0, y0, cw, ch) { const a = []; [...s].forEach((d, i) => DIG[d].forEach((row, y) => [...row].forEach((b, x) => b === '1' && a.push([x0 + (i * 6 + x + .5) * cw, y0 + (y + .5) * ch, i * 6 + x, y])))); return a; }
const YEAR = [...digitCells('20', L, 190, 85.1, 61), ...digitCells('26', L, 190 + 7.6 * 61, 85.1, 61).map(c => [c[0], c[1], c[2], c[3] + 7.6])];

// the apps' real logos: box = bounds of the mark, w = stroke width (0 = filled), v = heat.
// ramp goes from the logo's own ground to its own ink, so each one is a heat map in brand colours
const LOGO = {
  Asterglass: { box: [109, 97, 199, 225], ramp: ['#0B0618', '#241048', '#5A2A9C', '#A95FDF', '#CBA8E8', '#EDE4F5', '#FFFFFF'],
    marks: [{ d: 'M123 170L192 210L123 250', w: 28, v: .98 }, { d: 'M224 111L224 192L293 151', w: 28, v: .52 }, { d: 'M224 308L224 228L293 268', w: 28, v: .7 }] },
  SystemKit: { box: [12, 12, 40, 40], ramp: ['#171717', '#3A1420', '#8C2B20', '#E4682A', '#FFB65E', '#FFEBCB', '#FFFFFF'],
    marks: [{ d: 'M14 23 32 14l18 9-18 9-18-9ZM14 32l18 9 18-9M14 41l18 9 18-9', w: 4, v: .98 }] },
  Echoes: { box: [54.5, 64.5, 271, 251], ramp: ['#FFF8F0', '#FFE6D6', '#FFCBB2', '#FFAC8E', '#FF8A6F', '#FF7456', '#F4583C'],
    marks: [{ d: 'M100.5 107a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0M193.5 107a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0M54.5 190a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0M240.5 190a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0M100.5 273a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0M193.5 273a42.5 42.5 0 1 0 85.0 0a42.5 42.5 0 1 0 -85.0 0', w: 0, v: .86 }] },
  Agentarium: { box: [12.5, 8.5, 40, 41.5], ramp: ['#183E35', '#1F5743', '#2F7A4E', '#5FA65B', '#98CC6E', '#C8ED90', '#EFFFC9'],
    marks: [{ d: 'M32 48V25M32 35C15 36 13 25 16 17c12 0 18 7 16 18Zm0-5c-2-12 6-20 18-19 1 12-6 20-18 19Z', w: 4, v: .92, fill: 1 }] },
  DesignKit: { box: [2.7, 4.7, 27.4, 22.6], ramp: ['#3158ED', '#4A5CF6', '#7A6CFF', '#B48DFF', '#E2BCFF', '#F7E9FF', '#FFFFFF'],
    marks: [{ d: 'M4 6v20h5c6 0 9-4 9-10S15 6 9 6H4M22 6v20M29 7l-7 9 7 9', w: 2.5, v: .98 }] },
  GiPU: { box: [0, 0, 56, 56], ramp: ['#F4F6F8', '#FFE2CF', '#FFB386', '#FF5A09', '#B53A0C', '#4B2721', '#1C1E21'],
    marks: [{ d: 'M45.619 13.216A23 23 0 1 0 51 28', w: 10, v: 1 }, { d: 'M26.5 28a7.5 7.5 0 1 0 15.0 0a7.5 7.5 0 1 0 -15.0 0', w: 0, v: .52 }] },
};
// turns a logo into heat blocks: a block shrinks where the shape only covers part of its cell
function logoCells({ box: [bx, by, bw, bh], marks }, height = 178, p = 7.4) {
  const k = height / bh, nx = Math.ceil(bw * k / p), ny = Math.ceil(height / p), q = 8, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), cells = [];
  cv.width = nx * q; cv.height = ny * q;
  for (const m of marks) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    const f = k * q / p; g.setTransform(f, 0, 0, f, (cv.width - bw * f) / 2 - bx * f, (cv.height - bh * f) / 2 - by * f);
    const d = new Path2D(m.d); g.lineCap = m.w === 2.5 ? 'butt' : 'round'; g.lineJoin = m.w === 2.5 ? 'miter' : 'round'; g.lineWidth = m.w;
    if (!m.w || m.fill) g.fill(d); if (m.w) g.stroke(d);
    const a = g.getImageData(0, 0, cv.width, cv.height).data;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let c = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) c += a[((y * q + j) * cv.width + x * q + i) * 4 + 3]; c /= q * q * 255; if (c > .28) cells.push([(x - (nx - 1) / 2) * p, (y - (ny - 1) / 2) * p, (p - 1.1) * Math.sqrt(c), m.v, x, y]); }
  }
  return cells;
}
const TOP = Object.entries(G.projects).sort((a, b) => b[1] - a[1]).slice(0, 6);

const calX = d => L + 62 + (+d.slice(8) - .5) * 28.2;
const calY = m => 520 + (m - .5) * 55;

// play triangle made of exactly one block per hour watched
const HOURS = Math.round(Y.watch_hours);
const TRI = (() => { const a = []; let p = 30; const build = p => { const r = [], w = 700, h = 760; for (let x = p / 2; x < w; x += p) { const hh = h * (1 - x / w); const n = Math.floor(hh / p); for (let j = 0; j < n; j++) r.push([x, (j - (n - 1) / 2) * p]); } return r; }; while (build(p).length < HOURS) p -= .02; const r = build(p); r.length = HOURS; return { p, r }; })();
// orchestra seating: one seat per subagent on the peak day
const SEATS = (() => { const radii = [170, 232, 294, 356, 418, 480], n = C.peak_subagents, sum = radii.reduce((a, b) => a + b); let left = n; const s = []; radii.forEach((r, i) => { const c = i === radii.length - 1 ? left : Math.round(n * r / sum); left -= c; for (let j = 0; j < c; j++) { const a = Math.PI * (1 - (j + .5) / c); s.push([Math.cos(a) * r, -Math.sin(a) * r * .98, i, j / c]); } }); return s; })();
const SPOKES = G.hours;

const GOOGLE = `<svg class="logo" viewBox="0 0 272 92" style="position:absolute" aria-label="Google"><path fill="#EA4335" d="M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"/><path fill="#FBBC05" d="M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"/><path fill="#4285F4" d="M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z"/><path fill="#34A853" d="M225 3v65h-9.5V3h9.5z"/><path fill="#EA4335" d="M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z"/><path fill="#4285F4" d="M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z"/></svg>`;
const APPSTORE = '<span class="store"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>App Store</span>';
// where each project stands, shown as a tag on the last card
const TAG = { Asterglass: 'Soon open-sourced', SystemKit: '<i class="dot"></i>Live now', Echoes: 'Soon on' + APPSTORE };
const SUM = 692;                                            // centre line of June on the summer card
// trophies and a stopwatch, one block per cell
const TROPHY = ['00111111100', '11111111111', '10111111101', '10111111101', '11111111111', '00111111100', '00011111000', '00001110000', '00000100000', '00011111000', '00111111100'];
const CLOCK = ['00001110000', '00000100000', '00111111100', '01100000110', '11000100011', '11000100011', '11000111011', '11000000011', '01100000110', '00111111100'];

// ---------------------------------------------------------------- cards
const cards = [
{ id: 'title', dur: 3.5, ground: INK, ink: PALE, ramp: IRON, still: 2.6,
  html: `<div class="t body name" style="left:${L}px;top:76px;font-weight:700">Arboy Magomba</div>
    <div class="t head" style="left:${L}px;top:1146px;font-size:64px;font-weight:760">${ln('My year in software,', 'as a heat map' + cur)}</div>`,
  draw(t, e) {
    // frame zero is already a finished poster: it is the thumbnail
    YEAR.forEach(([x, y, i, j], k) => {
      const wave = .5 + .5 * Math.sin(i * .62 + j * .5 - t * 3.1), k0 = out(seg(t, .02 * i, .8));
      const v = .34 + .62 * wave * (.75 + .25 * k0);
      heat.add(x, y, 78, 55, v, { r: 12, spread: 34 + 12 * wave, power: .55 * v });
    });
    heat.end(this.ramp, t, { haze: 44, gain: .62 });
    reveal(e.head, t + .7, 0, { wide: 112 });
  } },

{ id: 'year', dur: 4.5, ground: PLUM, ink: PALE, ramp: [PLUM, '#5427B4', '#A3149F', '#F0324F', '#FF8420', '#FFD04A', '#FFFCEB'], still: 3.9,
  html: `<div class="t big n" style="left:${L - 8}px;top:92px">${num(G.contributions)}</div>
    <div class="t body d" style="left:${L}px;top:350px">contributions on GitHub. Every block is<br>a day, and hotter means more.${cur}</div>
    ${[...'JFMAMJJASOND'].map((m, i) => `<div class="t note m" style="left:${L}px;top:${calY(i + 1) - 14}px;font-weight:750">${m}</div>`).join('')}
    <div class="t note src" style="left:${L}px;top:1222px;opacity:.85">Busiest day: ${longDate(G.best_day[0])}, with ${G.best_day[1]} contributions<br>github.com/arboydev27, January 1 to ${longDate(M.range[1])}</div>`,
  init(e) { this.fs = fit(e.n, R - L); },
  draw(t, e) {
    const k = seg(t, .35, 2.1), at = k * (dayList.length + 9); let sum = 0;
    dayList.forEach((d, i) => { const on = clamp((at - i) / 9), c = G.days[d]; if (i < at) sum += c;
      const h = c ? .3 + .7 * Math.sqrt(c / maxDay) : .1; const pop = 1 + .5 * Math.sin(Math.PI * on) * (c ? 1 : .2);
      heat.add(calX(d), calY(+d.slice(5, 7)), 22 * pop * Math.min(1, on * 3), 40 * pop * Math.min(1, on * 3), h * on, { r: 6, spread: 10 + 20 * h, power: c ? h * h * 1.15 : 0 }); });
    heat.end(this.ramp, t, { haze: 26, gain: .9 });
    e.n.textContent = num(k >= 1 ? G.contributions : sum);
    e.ms ??= [...e.root.querySelectorAll('.m')]; e.ms.forEach((m, i) => fade(m, t, .3 + i * .05));
    fade(e.d, t, .45); fade(e.src, t, 1.2);
  } },

{ id: 'summer', dur: 4, ground: ICE, ink: '#12305C', ramp: [ICE, '#A4E0EA', '#8CC4F3', '#B39BF2', '#FF7FA8', CORAL, CORAL], still: 3.2,
  html: `<div class="t head" style="left:${L}px;top:86px;font-size:104px">${ln('All summer:', 'one contribution')}</div>
    <div class="t body d" style="left:${L}px;top:396px;font-size:46px;font-weight:700">I was interning at</div>${GOOGLE}
    ${['June', 'July', 'August'].map((m, i) => `<div class="t body m" style="left:${L}px;top:${SUM - 128 + i * 222}px;font-weight:720">${m}</div>`).join('')}`,
  origin: () => [calX('2026-07-16'), calY(7) + 27, 860, 3],
  draw(t, e) {
    const k = io(seg(t, .15, .9));
    dayList.filter(d => +d.slice(5, 7) > 5 && +d.slice(5, 7) < 9).forEach((d, i) => { const m = +d.slice(5, 7) - 6, c = G.days[d], day = +d.slice(8);
      const x = mix(calX(d), L + (day - .5) * 30.2, k), y = mix(calY(m + 6), SUM + m * 222, k);
      const br = .13 + .035 * Math.sin(t * 1.6 + day * .35 + m);
      if (c) { const g = back(seg(t, 1.5, .7)); heat.add(x, y, 24 * (1 + .12 * g), mix(40, 132, k), .16 + .84 * clamp(g), { r: 7, spread: 22 + 50 * clamp(g), power: 1.5 * clamp(g) * (1 + .12 * Math.sin(t * 6.283)) }); }
      else heat.add(x, y, 24, mix(40, 132, k), br, { r: 7, power: 0, spread: 1 }); });
    heat.end(this.ramp, t, { haze: 34, gain: 1, grain: .045 });
    reveal(e.head, t, .25); fade(e.d, t, 1.1);
    { const k = back(seg(t, 1.3, .55)); css(e.logo, { left: '534px', top: '324px', width: '474px', height: '160.3px', transformOrigin: '0 60%', transform: `scale(${mix(.6, 1, k)})`, opacity: seg(t, 1.3, .15) }); }
    e.ms ??= [...e.root.querySelectorAll('.m')]; e.ms.forEach((m, i) => fade(m, t, .6 + i * .08));
  } },

{ id: 'october', dur: 4.5, ground: CORAL, ink: '#2B0410', ramp: [CORAL, '#C41834', '#8E0C3E', '#FF7A1F', '#FFA62B', '#FFD559', '#FFFBE6'], still: 3.7,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:92px">${ln('Then October did', 'more than double', 'the nine months', 'before it' + cur)}</div>
    <div class="t big a" style="left:${L - 3}px;top:1150px;font-size:104px;font-stretch:125%">${oct}</div><div class="t body al" style="left:${L}px;top:1246px">October</div>
    <div class="t big b" style="left:588px;top:1150px;font-size:104px;font-stretch:125%">${before}</div><div class="t body bl" style="left:590px;top:1246px">Jan to Sept</div>`,
  origin: () => [L + 30.5 * 30.2, SUM + 2 * 222, 28, 138],
  draw(t, e) {
    const cols = 24, pw = 17.4, ph = 14.2, base = 1118, tower = (x0, n, at, d, f) => { const k = io(seg(t, at, d)); for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols), on = clamp((k * (n + 30) - i) / 30); if (on <= 0) continue;
      const [h, p] = f(i, r); heat.add(x0 + (c + .5) * pw, base - (r + .5) * ph - (1 - out(on)) * 120, 13.4, 10.6, h, { r: 3, spread: 13, power: p * on }); } };
    tower(L, oct, .5, 1.7, (i, r) => [.74 + .24 * (.5 + .5 * Math.sin(r * .33 - t * 4 + (i % 24) * .16)), .16]);
    tower(590, before, .5, 1.4, () => [.32, 0]);
    heat.end(this.ramp, t, { haze: 22, gain: .55, grain: .05 });
    reveal(e.head, t, .2); const k = io(seg(t, .5, 1.7));
    e.a.textContent = num(oct * k); e.b.textContent = num(before * io(seg(t, .5, 1.4))); for (const x of ['a', 'al', 'b', 'bl']) fade(e[x], t, .4);
  } },

{ id: 'hacks', dur: 4.5, ground: GOLD, ink: INK, ramp: [GOLD, GOLD, GOLD, GOLD, GOLD, GOLD, GOLD], still: 3.8,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:92px">${ln('Three hackathons', 'in 17 days. Two wins' + cur)}</div>` +
    [['GiPU', 'HackMidwest', 'October 10', UV, PINK], ['Echoes', 'SASEHacks', 'October 24', CORAL, PALE], ['Wink', 'Built in 5 hours', 'October 26', INK, GOLD]].map(([n, a, b, bg, fg], i) =>
      `<div class="band" style="position:absolute;left:0;width:1080px;top:${330 + i * 340}px;height:340px;background:${bg};color:${fg}"><canvas style="width:380px;height:340px;right:auto;bottom:auto"></canvas><div class="t big w" style="position:absolute;left:346px;top:44px">${n}</div><div class="t body" style="position:absolute;left:352px;top:262px;font-weight:700">${a}</div><div class="t body" style="position:absolute;right:${L}px;top:262px">${b}</div></div>`).join(''),
  init(e) { e.w = [...e.root.querySelectorAll('.w')]; e.b = [...e.root.querySelectorAll('.band')]; e.c = e.b.map(b => b.querySelector('canvas'));
    // widest cut of the typeface that still fits beside the icon
    this.fit = e.w.map(w => { w.style.fontSize = '232px'; let a = 50, b = 150; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; w.style.fontStretch = m + '%'; if (w.scrollWidth > R - 346 - 8) b = m; else a = m; } w.style.fontStretch = a + '%'; return [a, (R - 346 - 8) / w.scrollWidth]; }); },
  draw(t, e) {
    reveal(e.head, t, .2);
    const ramps = [[UV, '#6A2CF0', '#C23CD8', '#FF5A7A', '#FF9A2B', '#FFD04A', '#FFFCEB'], [CORAL, '#FF6A24', '#FF8A2A', '#FFA62B', '#FFC93B', '#FFE58A', '#FFFCEB'], [INK, '#2A0E86', '#5A128F', '#8A3A10', '#C97A10', GOLD, GOLD]];
    e.b.forEach((b, i) => { const at = .55 + i * .5, k = out(seg(t, at, .6)), win = i < 2; b.style.clipPath = `inset(0 ${(1 - k) * 100}% 0 0)`;
      const w = e.w[i], [st, sx] = this.fit[i], g = out(seg(t, at + .05, 1.1)); css(w, { fontStretch: mix(50, st, g) + '%', transformOrigin: '0 0', transform: `scaleX(${mix(1, sx, g)})` });
      if (k <= 0) return; heat.begin(); const art = win ? TROPHY : CLOCK, ph = win ? 21.6 : 23;
      art.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '1') return; const on = back(seg(t, at + .2 + (art.length - y) * .035 + Math.abs(x - 5) * .012, .35)); if (on <= 0) return;
        const glint = Math.exp(-(((x + y * .7 - ((t - at - .7) * 11 % 30)) / 1.7) ** 2)), v = win ? .74 + .14 * Math.sin(x * .5 + y * .4 - t * 4) + .2 * glint : .8;
        heat.add(L + 9 + 10 + (x - 0) * 20.2, 170 + (y - (art.length - 1) / 2) * ph, 17.4 * on, (ph - 3.2) * on, Math.min(1, v), { r: 4.5, spread: win ? 24 + 8 * glint : 10, power: win ? .34 + .3 * glint : .04 }); }));
      heat.end(ramps[i], t + i * 3, { haze: 22, gain: .7, grain: 0 });
      const c = e.c[i], s = heat.canvas.width / W; if (c.width !== 380 * s) { c.width = 380 * s; c.height = 340 * s; } c.getContext('2d').drawImage(heat.canvas, 0, 0, 380 * s, 340 * s, 0, 0, 380 * s, 340 * s); });
  } },

{ id: 'night', dur: 4.5, ground: UV, ink: PALE, ramp: [UV, '#5A2CF0', '#8C3CF2', '#FF4F8B', '#FF8A2B', '#FFD04A', '#FFFCEB'], still: 3.8,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:92px">${ln('Nearly 1 in 4', 'commits landed', 'after midnight' + cur)}</div>
    <div class="t big n" style="left:0;width:1080px;text-align:center;top:786px;font-size:122px;font-stretch:120%"></div>
    <div class="t note h" style="left:0;width:1080px;text-align:center;top:886px;font-size:28px">midnight to 5 AM</div>
    <div class="t note src" style="left:${L}px;top:1252px;opacity:.85">${num(G.night)} of ${num(G.commits)} commits. One spoke per hour, midnight at the top.</div>`,
  draw(t, e) {
    const cx = 540, cy = 830, per = Math.max(...SPOKES) / 21.8; // longest spoke is always 22 blocks
    SPOKES.forEach((c, h) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2 + Math.PI / 24, n = c / per, night = h < 5;
      for (let i = 0; i < n; i++) { const on = out(seg(t, .4 + h * .045 + i * .02, .5)); const r = 188 + i * 11.6 * on; const frac = Math.min(1, n - i);
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; const hv = night ? .6 + .38 * (.5 + .5 * Math.sin(i * .45 - t * 5 + h)) : .24 + .05 * Math.sin(i * .4 - t * 2);
        heat.add(x, y, (33 + i * 1.2) * on, 8.6 * on * frac, on * hv, { r: 3.5, spread: 20, power: night ? .26 : .02, rot: a + Math.PI / 2 }); } });
    heat.end(this.ramp, t, { haze: 30, gain: .5 });
    reveal(e.head, t, .2); e.n.textContent = Math.round(nightPct * io(seg(t, .4, 1.3))) + '%'; fade(e.n, t, .3); fade(e.h, t, .5); fade(e.src, t, 1.2);
  } },

{ id: 'quote', dur: 4, ground: PINK, ink: '#33052B', ramp: [PINK, PINK, '#FF7FB6', '#FF5C7A', CORAL, CORAL, CORAL], still: 3.2,
  html: `<div class="t body k" style="left:${L}px;top:86px;font-weight:700">October 21, on my YouTube channel:</div>
    <div class="t head" style="left:${L}px;top:196px;font-size:166px;font-weight:900;line-height:.93">${ln('I used', '2 billion', 'AI tokens', 'in 2 weeks')}</div>
    <div class="t body d" style="left:${L}px;top:1168px;font-weight:700;font-size:54px">I thought that was a lot.${cur}</div>`,
  draw(t, e) {
    // the play button: one coral block with a triangle cut by the type colour
    const k = back(seg(t, .5, .6)); heat.add(222, 960, 300 * k, 210 * k, .9, { r: 54, spread: 46, power: .8 + .15 * Math.sin(t * 6.283) });
    heat.end(this.ramp, t, { haze: 26, gain: .8, grain: .05 });
    e.p ??= (() => { const s = document.createElement('div'); css(s, { position: 'absolute', left: '186px', top: '905px', width: '96px', height: '110px', background: PALE, clipPath: 'polygon(0 0,100% 50%,0 100%)' }); e.root.append(s); return s; })();
    e.p.style.transform = `scale(${k})`;
    fade(e.k, t, .1); reveal(e.head, t, .3, { wide: 116, stagger: .1 }); fade(e.d, t, 1.9);
  } },

{ id: 'november', dur: 4, ground: INK, ink: PALE, ramp: IRON, still: 3.1, headWidth: 420,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:104px">${ln('Then', 'came', 'November')}</div>
    <div class="t body d" style="left:${L}px;top:336px;font-weight:700"></div>
    <div class="t note src" style="left:${L}px;top:1252px;opacity:.75">Tokens per day across Codex, Claude Code and Antigravity</div>`,
  bar(i, t) { const x = L + (i + .5) * (R - L) / tokDays.length; const px = 520 / .4e9; return [x, 1200, tokDays[i][1] * px]; },
  draw(t, e) {
    const at = seg(t, .35, 3.0) ** .92 * (peakI + 1.0); let run = 0;
    tokDays.forEach(([d, v], i) => { const on = out(clamp((at - i) / 3.2)); if (i <= at) run = i; if (on <= 0 || !v || i > peakI) return;
      const [x, b, h0] = this.bar(i), h = h0 * on, hv = .22 + .78 * Math.min(1, (v / 1.3e9) ** .55);
      heat.add(x, b - h / 2, 7.6, h, hv * (.92 + .08 * Math.sin(t * 9 + i)), { r: 3.5, spread: 12 + 34 * hv, power: hv * hv * .75 }); });
    const f = seg(t, 3.2, .8); if (f > 0) { const [x] = this.bar(peakI); heat.add(x, 600, 8 + 26 * io(f), 1500 * Math.min(1, f * 4), .4 + .6 * io(Math.min(1, f * 3)), { r: 4, spread: 30 + 230 * io(f), power: 1.4 * io(Math.min(1, f * 2)) }); }
    heat.end(this.ramp, t, { haze: 40, gain: .8 });
    reveal(e.head, t, .1); const D = new Date(tokDays[Math.min(run, peakI)][0] + 'T12:00Z');
    e.d.textContent = D.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); fade(e.d, t, .3); fade(e.src, t, .5);
  } },

{ id: 'peak', dur: 5.5, ground: PALE, ink: '#1D0A2B', ramp: [PALE, '#FFE08A', '#FFB52E', '#FF7A1F', '#F0324F', '#D3125F', '#D3125F'], still: 4.6,
  html: `<div class="t big n" style="left:${L - 8}px;top:92px">2.1B</div>
    <div class="t head" style="left:${L}px;top:338px;font-size:80px">${ln('tokens in one day')}</div>
    <div class="t body row" style="left:${L}px;top:470px;font-size:46px;font-weight:640;line-height:1.24">At 1:09 AM I typed one prompt:<br>“continue with the work.”</div>${[[num(C.peak_subagents), 'subagents'], [num(C.peak_calls), 'tool calls']].map(([a, b], i) => `<div class="t row" style="left:${L}px;top:${622 + i * 100}px;font-size:88px;font-weight:850;font-stretch:120%;letter-spacing:-.04em">${a} <span style="font-weight:560;font-stretch:104%;letter-spacing:-.02em">${b}</span>${i === 1 ? cur : ''}</div>`).join('')}
    <div class="t note src" style="left:${L}px;top:1216px;white-space:normal;width:936px">November 29. The full run is ${bil(total)}B tokens since September 24, and ${Math.round(A.cache_read_share * 100)}% of them are cached context being re-read.</div>`,
  origin: () => { const x = L + (peakI + .5) * (R - L) / tokDays.length; return [x, 675, 30, 1350]; },
  init(e) { fit(e.n, R - L); e.r = [...e.root.querySelectorAll('.row')]; },
  draw(t, e) {
    const px = 320 / A.peak[1], k = out(seg(t, .4, 1.2));
    tokDays.forEach(([d, v], i) => { if (!v) return; const x = L + (i + .5) * (R - L) / tokDays.length, h = Math.max(3, v * px * k), p = i === peakI; heat.add(x, 1190 - h / 2, 7.4, h, p ? .98 : .3 + .3 * v / 1.7e9, { r: 3, spread: p ? 26 : 8, power: p ? .9 : .1 }); });
    heat.end(this.ramp, t, { haze: 18, gain: .8, grain: .045 });
    const w = 50 + 100 * out(seg(t, .1, 1)); css(e.n, { transform: `scaleX(${mix(.35, 1, out(seg(t, .1, 1)))})`, transformOrigin: '0 0' });
    reveal(e.head, t, .5); e.r.forEach((r, i) => fade(r, t, 1.5 + i * .5, .5, 40)); fade(e.src, t, 3);
  } },

{ id: 'leverage', dur: 4.5, ground: MAG, ink: PALE, ramp: [MAG, '#E52A5E', '#FF5A4A', '#FF8A2B', '#FFB62E', '#FFDD6B', '#FFFCEB'], still: 3.7,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:92px">${ln('For every prompt', 'I typed, agents made', `${perPrompt} tool calls` + cur)}</div>
    <div class="t note src" style="left:${L}px;top:1252px;opacity:.9">${num(C.prompts)} prompts, ${num(C.tool_calls)} tool calls in Claude Code since October 16</div>`,
  draw(t, e) {
    const cols = Math.round(Math.sqrt(perPrompt)), pw = (R - L) / cols, ph = 748 / Math.ceil(perPrompt / cols), y0 = 470, m = seg(t, .9, 1.5);
    const pul = 1 + .06 * Math.sin(t * 12.566) * (1 - m);
    for (let i = 0; i < perPrompt; i++) { const c = i % cols, r = Math.floor(i / cols), tx = L + (c + .5) * pw, ty = y0 + (r + .5) * ph, dist = Math.hypot(tx - 540, ty - 820) / 640;
      const k = io(clamp((m * 1.7 - dist * .7))), sz = mix(230 * out(seg(t, .3, .5)) * pul, pw - 14, k);
      const h = mix(.97, .5 + .46 * (.5 + .5 * Math.sin(dist * 9 - t * 5)), k);
      heat.add(mix(540, tx, k), mix(820, ty, k), sz, mix(sz, ph - 13, k), h, { r: mix(44, 13, k), spread: mix(40, 22, k), power: mix(.02, .42, k) }); }
    heat.end(this.ramp, t, { haze: 30, gain: .7, grain: .06 });
    reveal(e.head, t, .2); fade(e.src, t, 1.6);
  } },

{ id: 'agents', dur: 4.5, ground: INK, ink: PALE, ramp: [INK, '#2A0E86', '#8A10B4', '#EE2A5B', '#FF7A1F', '#FFC93B', '#FFFBE6'], still: 3.7,
  html: `<div class="t body k" style="left:${L}px;top:86px;font-weight:700">My top artist was a model</div>
    <div class="t big a" style="left:${L - 7}px;top:176px;color:#FFC93B">Claude</div><div class="t big b" style="left:${L - 7}px;top:176px;color:#FFC93B">Opus 5.5</div>
    <div class="t body d" style="left:${L}px;top:1010px;font-weight:700;opacity:0"></div>
    ${A.models.slice(1, 5).map(([m, v], i) => `<div class="t body r" style="left:${L}px;right:${L}px;top:${1016 + i * 58}px;font-weight:640;display:flex;justify-content:space-between"><span>${i + 2}&ensp;${pretty[m]}</span><span>${v >= 1e9 ? bil(v) + 'B' : (v / 1e6).toFixed(0) + 'M'} tokens</span></div>`).join('')}
    <div class="t body s" style="left:${L}px;top:880px;font-weight:700;font-size:52px">${bil(topModel[1])}B tokens, ${Math.round(share * 100)}% of everything${cur}</div>`,
  init(e) { this.s1 = fit(e.a, R - L); this.s2 = fit(e.b, R - L); e.b.style.top = 176 + this.s1 * .8 + 'px'; this.y = 176 + this.s1 * .8 + this.s2 * .82; e.r = [...e.root.querySelectorAll('.r')]; },
  draw(t, e) {
    // 100 blocks, one per percent
    const n = Math.round(share * 100), cols = 25, pw = (R - L) / cols, y0 = this.y + 44, ph = (850 - y0) / 4;
    for (let i = 0; i < 100; i++) { const c = Math.floor(i / 4), r = i % 4, on = out(seg(t, .7 + c * .035, .5)), mine = i < n; heat.add(L + (c + .5) * pw, y0 + (r + .5) * ph, (pw - 7) * on, (ph - 7) * on, mine ? .55 + .43 * (.5 + .5 * Math.sin(c * .45 + r * .6 - t * 4)) : .2, { r: 7, spread: 26, power: mine ? .5 * on : .04 }); }
    heat.end(this.ramp, t, { haze: 34, gain: .8 });
    fade(e.k, t, .15); for (const [x, at] of [['a', .3], ['b', .42]]) css(e[x], { transform: `scaleX(${mix(.2, 1, out(seg(t, at, .8)))})`, transformOrigin: '0 0', opacity: seg(t, at, .15) });
    fade(e.s, t, 1.2); e.r.forEach((r, i) => fade(r, t, 1.6 + i * .12));
  } },

{ id: 'projects', dur: 4.5, ground: ICE, ink: '#12305C', ramp: IRON, still: 3.7,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:104px">${ln('On repeat' + cur)}</div>
    <div class="t body k" style="left:${L}px;top:214px">My most-played projects, by commits</div>` +
    TOP.map(([n, c], i) => `<div class="tile" style="position:absolute;left:${L + (i % 2) * 480}px;top:${312 + Math.floor(i / 2) * 330}px;width:456px"><canvas width="456" height="232" style="position:static;width:456px;height:232px;border-radius:26px;display:block"></canvas><div class="t body" style="margin-top:14px;font-weight:720;display:flex;justify-content:space-between"><span>${n}</span><span style="font-weight:560">${c}</span></div></div>`).join(''),
  init(e) { e.t = [...e.root.querySelectorAll('.tile')]; e.cells = TOP.map(([n]) => logoCells(LOGO[n])); },
  sheet: true,
  draw(t, e) {
    TOP.forEach(([n], i) => { heat.begin(); const on = out(seg(t, .4 + i * .1, .7));
      e.cells[i].forEach(([x, y, z, v, cx, cy]) => { const w = .5 + .5 * Math.sin(cx * .3 + cy * .22 - t * 4 + i); heat.add(228 + x * on, 116 + y, z * on, z, v * (.9 + .1 * w), { r: 1.6, spread: 10, power: .06 + .05 * w }); });
      heat.end(LOGO[n].ramp, t + i * 5, { haze: 9, gain: .75, grain: .035 }); const c = e.t[i].firstChild, s = heat.canvas.width / W; c.width = 456 * s; c.height = 232 * s; c.getContext('2d').drawImage(heat.canvas, 0, 0, 456 * s, 232 * s, 0, 0, 456 * s, 232 * s);
      const k = back(seg(t, .35 + i * .1, .6)); css(e.t[i], { transform: `translateY(${(1 - k) * 90}px)`, opacity: seg(t, .35 + i * .1, .2) }); });
    reveal(e.head, t, .15); fade(e.k, t, .35);
  } },

{ id: 'youtube', dur: 5, ground: CORAL, ink: '#2B0410', ramp: [CORAL, '#FF5A24', '#FF7F2A', '#FFA62B', '#FFC93B', '#FFE58A', '#FFFCEB'], still: 4.2,
  html: `<div class="t head" style="left:${L}px;top:84px;font-size:92px">${ln(`I put ${Y.uploaded_hours.toFixed(1)} hours on YouTube.`, `People watched ${HOURS}` + cur)}</div>
    <div class="t body d" style="left:${L}px;top:262px">My channel, ArboyInn8K, started March 31.<br>Each block is an hour watched.</div>
    ${[[num(Y.views), 'views'], [num(Y.subscribers), 'subscribers'], [Y.uploads, 'uploads']].map(([a, b], i) => `<div class="s" style="position:absolute;left:${[L, 430, 780][i]}px;top:1140px"><div class="t" style="font-size:78px;font-weight:850;font-stretch:112%;letter-spacing:-.04em">${a}</div><div class="t body" style="margin-top:8px">${b}</div></div>`).join('')}`,
  init(e) { e.st = [...e.root.querySelectorAll('.s')]; },
  draw(t, e) {
        TRI.r.forEach(([x, y], i) => { const on = out(seg(t, .5 + x / 700 * 1.3 + rnd(i) * .15, .45)); const d = x / 700; const v = .4 + .56 * (.5 + .5 * Math.sin(d * 7 + y * .006 - t * 4.2));
      heat.add(210 + x, 742 + y, (TRI.p - 5) * on, (TRI.p - 5) * on, v * on, { r: 5, spread: 18, power: .16 }); });
    heat.end(this.ramp, t, { haze: 26, gain: .6, grain: .05 });
    reveal(e.head, t, .2); fade(e.d, t, .8); e.st.forEach((s, i) => fade(s, t, 1.7 + i * .15));
  } },

{ id: 'persona', dur: 5, ground: UV, ink: PALE, ramp: [UV, '#5A2CF0', '#B23CE0', '#FF4F8B', '#FF8A2B', '#FFD04A', '#FFFCEB'], still: 4.1,
  html: `<div class="t body k" style="left:${L}px;top:86px;font-weight:700">My 2026 developer personality</div>
    <div class="t head" style="left:${L}px;top:156px;font-size:140px;font-weight:880;line-height:.93">${ln('The Night', 'Conductor' + cur)}</div>
    <div class="t body d" style="left:${L}px;top:440px;font-size:46px;font-weight:640">I send one prompt after midnight,<br>and ${C.peak_subagents} subagents start playing.</div>`,
  draw(t, e) {
    const cx = 540, cy = 1206, sweep = Math.PI * (1.0 - (.5 + .5 * Math.sin(t * 3.1416)));
    SEATS.forEach(([x, y, r, f], i) => { const on = out(seg(t, .4 + r * .12 + f * .25, .5)), a = Math.atan2(-y, x), near = Math.exp(-(((a - sweep) / .42) ** 2)); const v = .3 + .1 * Math.sin(t * 6.28 + r) + .62 * near;
      heat.add(cx + x, cy + y - near * 10, 31 * on, (38 + 12 * near) * on, clamp(v), { r: 8, spread: 22 + 12 * near, power: .06 + .75 * near, rot: Math.PI / 2 - a }); });
    const k = back(seg(t, .3, .6)); heat.add(cx, cy + 6, 62 * k, 92 * k, 1, { r: 12, spread: 34, power: 1.1 });
    for (let i = 0; i < 9; i++) heat.add(cx + Math.cos(sweep) * (60 + i * 9), cy - 30 - Math.sin(sweep) * (60 + i * 9), 9 * k, 9 * k, 1, { r: 4, spread: 9, power: .3 });
    heat.end(this.ramp, t, { haze: 26, gain: .75 });
    fade(e.k, t, .15); reveal(e.head, t, .25, { wide: 112 }); fade(e.d, t, .9);
  } },

{ id: 'share', dur: 6, ground: GOLD, ink: '#1D0A2B', ramp: [GOLD, '#FFC247', '#FF8F1F', '#FF5A24', '#E01E55', '#7A1290', '#1D0A4B'], still: 3.6,
  html: `<div class="t big n" style="left:${L - 6}px;top:92px">2026</div>
    <div class="t body k" style="right:${L}px;top:330px;font-weight:700">Arboy Magomba</div><div class="t body k2" style="left:${L}px;top:330px;font-weight:700">The Night Conductor</div>
    ${[[num(G.contributions), 'contributions'], [bil(total) + 'B', 'tokens since September'], [num(C.tool_calls), 'agent tool calls'], [num(HOURS), 'hours watched on YouTube']].map(([a, b], i) => `<div class="s" style="position:absolute;left:${L + (i % 2) * 440}px;top:${776 + Math.floor(i / 2) * 158}px"><div class="t" style="font-size:88px;font-weight:850;font-stretch:116%;letter-spacing:-.045em">${a}</div><div class="t note" style="font-size:30px;margin-top:6px;font-weight:620">${b}</div></div>`).join('')}
    <div class="s" style="position:absolute;left:${L}px;top:1106px"><div class="t note" style="font-size:30px;font-weight:620">Top models</div><div class="t body" style="margin-top:10px;font-weight:720;font-size:36px;line-height:1.24">${A.models.slice(0, 3).map(m => pretty[m[0]]).join('<br>')}</div></div>
    <div class="s" style="position:absolute;left:${L + 440}px;top:1106px"><div class="t note" style="font-size:30px;font-weight:620">Projects on repeat</div><div class="t body" style="margin-top:10px;font-weight:720;font-size:36px;line-height:1.24">${TOP.slice(0, 3).map(([n]) => n + (TAG[n] ? `<span class="live">${TAG[n]}</span>` : '')).join('<br>')}${cur}</div></div>`,
  init(e) { fit(e.n, R - L); e.st = [...e.root.querySelectorAll('.s')]; },
  draw(t, e) {
    const k = seg(t, .3, 1.2) * (dayList.length + 14);
    dayList.forEach((d, i) => { const c = G.days[d], on = clamp((k - i) / 14); heat.add(L + (+d.slice(8) - .5) * 30.2, 424 + (+d.slice(5, 7) - .5) * 26.5, 25 * on, 20 * on, c ? .36 + .64 * Math.sqrt(c / maxDay) : .1, { r: 4, spread: 12, power: c ? .5 * Math.sqrt(c / maxDay) : 0 }); });
    heat.end(this.ramp, t, { haze: 14, gain: .8, grain: .045 });
    css(e.n, { transform: `scaleX(${mix(.3, 1, out(seg(t, .1, .9)))})`, transformOrigin: '0 0' }); e.dot.style.opacity = FILM.hold ? 1 : .5 + .5 * (.5 + .5 * Math.cos(t * 6.2832)); fade(e.k, t, .5); fade(e.k2, t, .5); e.st.forEach((s, i) => fade(s, t, .7 + i * .12));
  } },
];

// ---------------------------------------------------------------- stage
const stage = document.getElementById('stage'), TR = .55;
let T = 0;
cards.forEach((c, i) => {
  const root = document.createElement('section'); root.className = 'card'; root.innerHTML = '<canvas></canvas>' + c.html; stage.append(root);
  const next = cards[(i + 1) % cards.length].ground; root.style.setProperty('--ground', c.ground); root.style.setProperty('--ink', c.ink); root.style.setProperty('--next', next);
  const e = { root, head: root.querySelector('.head'), cur: root.querySelector('.cur') };
  root.querySelectorAll('[class]').forEach(x => x.classList.forEach(k => { if (!['t', 'body', 'note', 'big', 'ln', 'head', 'cur'].includes(k) && !e[k]) e[k] = x; }));
  const cv = root.firstChild; cv.width = heat.canvas.width; cv.height = heat.canvas.height; c.cx = cv.getContext('2d'); c.e = e; c.start = T; T += c.dur;
});
const DUR = T;
function paint(c, t) {
  c.e.root.style.visibility = 'visible'; heat.begin(); c.draw(t, c.e);
  if (!c.sheet && c.id !== 'hacks') c.cx.drawImage(heat.canvas, 0, 0);
  if (c.e.cur) blink(c.e.cur, t, c.dur);
}
const scaleNow = () => stage.getBoundingClientRect().width / W;
function clipFrom(prev, c, t) {
  let b; if (c.origin) b = c.origin();
  else { const r = prev.e.cur.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = scaleNow(); b = [(r.left + r.width / 2 - s.left) / k, (r.top + r.height / 2 - s.top) / k, r.width / k, r.height / k]; }
  const k = seg(t, 0, TR), kk = k ** 3 * (k * (6 * k - 15) + 10), l = mix(b[0] - b[2] / 2, 0, kk), r = mix(W - b[0] - b[2] / 2, 0, kk), y1 = mix(b[1] - b[3] / 2, 0, kk), y2 = mix(H - b[1] - b[3] / 2, 0, kk);
  return `inset(${y1}px ${r}px ${y2}px ${l}px round ${mix(6, 40, Math.sin(Math.PI * kk))}px)`;
}
function seek(t) {
  t = ((t % DUR) + DUR) % DUR; let i = cards.findIndex(c => t < c.start + c.dur); const c = cards[i], lt = t - c.start;
  cards.forEach(x => { x.e.root.style.visibility = 'hidden'; });
  // the last card hands over to the first one, so the video loops without a visible seam
  if (i > 0 && lt < TR) { const p = cards[i - 1]; p.e.root.style.zIndex = 1; p.e.root.style.clipPath = 'none'; paint(p, p.dur + lt); c.e.root.style.zIndex = 2; paint(c, lt); c.e.root.style.clipPath = clipFrom(p, c, lt); }
  else { c.e.root.style.zIndex = 1; c.e.root.style.clipPath = 'none'; paint(c, lt); }
  const f = cards[0]; if (i === cards.length - 1 && lt > c.dur - TR) { const k = lt - (c.dur - TR); f.e.root.style.zIndex = 2; paint(f, 0); f.e.root.style.clipPath = clipFrom(c, f, k); }
}
function only(i, t = cards[i].still) { seek(cards[i].start + t); }

window.FILM = { ready: document.fonts.load('800 80px Anybody').then(() => document.fonts.ready).then(() => { cards.forEach(c => { c.e.root.style.visibility = 'visible'; if (c.e.head) shrink(c.e.head, c.headWidth || R - L); c.init?.(c.e); c.e.root.style.visibility = 'hidden'; }); seek(+(q.get('t') || 0)); }), seek, only, duration: DUR, cards: cards.map(c => ({ id: c.id, start: c.start, dur: c.dur, still: c.still })) };

// ---------------------------------------------------------------- player (skipped while rendering)
if (!q.has('render')) FILM.ready.then(() => {
  const ui = document.getElementById('ui'); let t = +(q.get('t') || 0), last = 0, play = !q.has('t');
  const size = () => { const s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `translate(${(innerWidth - W * s) / 2}px,${(innerHeight - H * s) / 2}px) scale(${s})`; }; size(); addEventListener('resize', size);
  const jump = d => { const i = cards.findIndex(c => t < c.start + c.dur); t = cards[(i + d + cards.length) % cards.length].start + (d < 0 ? .6 : 0); if (!play) seek(t); };
  ui.onclick = ev => jump(ev.clientX < innerWidth / 3 ? -1 : 1);
  addEventListener('keydown', ev => { if (ev.key === ' ') play = !play; if (ev.key === 'ArrowRight') jump(1); if (ev.key === 'ArrowLeft') jump(-1); });
  requestAnimationFrame(function f(n) { if (play) { t = (t + Math.min(.05, (n - last) / 1000)) % DUR; seek(t); } last = n; requestAnimationFrame(f); });
});
})();

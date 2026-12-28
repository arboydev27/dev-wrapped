// start time, ground and ink of every card: the page takes the colours of the card on screen
const CARDS = [
  [0, '#0E0819', '#FFF2CC'],
  [3.5, '#371A82', '#FFF2CC'],
  [8, '#BFEEF1', '#12305C'],
  [12, '#FF4322', '#2B0410'],
  [16.5, '#FFB21C', '#0E0819'],
  [21, '#3A14D8', '#FFF2CC'],
  [25.5, '#FFA7D3', '#33052B'],
  [29.5, '#0E0819', '#FFF2CC'],
  [33.5, '#FFF2CC', '#1D0A2B'],
  [39, '#D3125F', '#FFF2CC'],
  [43.5, '#0E0819', '#FFF2CC'],
  [48, '#BFEEF1', '#12305C'],
  [52.5, '#FF4322', '#2B0410'],
  [57.5, '#3A14D8', '#FFF2CC'],
  [62.5, '#FFB21C', '#1D0A2B'],
];
const $ = id => document.getElementById(id), v = $('v'), sound = $('sound'), play = $('play'), hear = $('hear'), seek = $('seek');
const theme = document.querySelector('meta[name=theme-color]'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

v.controls = false; $('bar').hidden = hear.hidden = false;                // without JavaScript the browser's own controls stay
v.muted = true;
if (!calm) v.play().catch(() => {});                        // some phones block this in low power mode: Play still works

let now = -1;
function follow() {
  const t = v.currentTime, i = CARDS.findLastIndex(c => t >= c[0]);
  if (i !== now && i >= 0) { now = i; const s = document.documentElement.style; s.setProperty('--ground', CARDS[i][1]); s.setProperty('--ink', CARDS[i][2]); theme.content = CARDS[i][1]; }
  if (document.activeElement !== seek || !v.paused) seek.value = t;
  if (!v.paused) requestAnimationFrame(follow);
}
const label = () => { play.textContent = v.paused ? 'Play' : 'Pause'; sound.textContent = v.muted ? 'Turn sound on' : 'Turn sound off'; };
const toggle = () => v.paused ? v.play().catch(() => {}) : v.pause();

// until the sound has been on once, a big button sits on the video and a tap anywhere on it works too
function listen() { const moveFocus = document.activeElement === hear; hear.hidden = true; sound.hidden = false; if (moveFocus) sound.focus({ preventScroll: true }); v.muted = false; v.currentTime = 0; v.play().catch(() => {}); }
hear.onclick = listen;
v.onclick = () => hear.hidden ? toggle() : listen();
sound.onclick = () => { v.muted = !v.muted; if (!v.muted) v.play().catch(() => {}); };
play.onclick = toggle;
seek.oninput = () => { v.currentTime = +seek.value; };
v.onplay = () => { label(); requestAnimationFrame(follow); };
v.onpause = v.onvolumechange = label;
v.onseeked = follow;
label();

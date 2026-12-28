"""Original soundtrack, synthesised from scratch and driven by the data. Writes out/soundtrack.wav.
120 BPM; card times come from cards.json so every cut lands on a beat."""
import json, sys, wave
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parent.parent
M = json.loads((ROOT / "data/metrics.json").read_text())
CARDS = {c["id"]: c for c in json.loads((ROOT / "data/cards.json").read_text())}
SR = 48000; B = .5
DUR = max(c["start"] + c["dur"] for c in CARDS.values()); N = int(DUR * SR)
rng = np.random.default_rng(27)
dry = np.zeros((N, 2)); wet = np.zeros((N, 2)); music = np.zeros((N, 2)); duck = np.ones(N)

def tt(d): return np.arange(int(d * SR)) / SR
def put(bus, x, at, g=1., pan=0.):
    i = int(round(at * SR)); idx = (i + np.arange(len(x))) % N          # tails wrap, so the loop is seamless
    np.add.at(bus, (idx, 0), x * g * np.sqrt((1 - pan) / 2) * 1.414); np.add.at(bus, (idx, 1), x * g * np.sqrt((1 + pan) / 2) * 1.414)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 6), len(x))
def hp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * (f / fc) ** 2 / (1 + (f / fc) ** 2), len(x))
def saw(f, d, det=0.):
    t = tt(d); y = np.zeros_like(t); k = 1
    while k * f < 9000 and k < 60: y += np.sin(2 * np.pi * k * f * (1 + det) * t + k * det * 900) / k; k += 1
    return y * .6
def env(d, a, r): t = tt(d); return np.minimum(1, t / a) * np.exp(-t / r)

t = tt(.42); KICK = np.sin(2 * np.pi * (47 * t + 34 * .034 * (1 - np.exp(-t / .034)) * 3.6)) * np.exp(-t / .15) + .25 * hp(rng.normal(size=len(t)), 3000) * np.exp(-t / .003)
t = tt(.3); CLAP = hp(lp(rng.normal(size=len(t)), 7000), 1100) * (np.exp(-t / .075) * .7 + sum(np.exp(-np.abs(t - o) / .004) for o in (0, .011, .023)) * .5)
t = tt(.09); HAT = hp(rng.normal(size=len(t)), 8000) * np.exp(-t / .018)
def pluck(m, d=.5, br=2600):
    f = hz(m); return lp(saw(f, d, .002) + saw(f, d, -.0025), br) * env(d, .002, .13)
def bell(m, d=1.6):
    f = hz(m); t = tt(d); return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t / .12) * np.sin(2 * np.pi * f * 3.01 * t))) * np.exp(-t / .42) * np.minimum(1, t / .002)
def whoosh(d):                                       # rises into the cut
    n = rng.normal(size=int(d * SR)); k = np.linspace(0, 1, len(n)); return (lp(n, 900) * (1 - k) + hp(lp(n, 6000), 800) * k) * k ** 3
def boom(d=1.3): t = tt(d); return np.sin(2 * np.pi * (38 * t + 5 * (1 - np.exp(-t / .1)))) * np.exp(-t / .38) * np.minimum(1, t / .003)

# F minor: i, VI, III, VII. two beats of space around cuts keeps the text readable
CH = [(41, [56, 60, 63, 67]), (37, [56, 60, 61, 65]), (44, [56, 60, 63, 68]), (39, [55, 58, 63, 67])]
def level(id):   # kick, clap, hats, bass, stabs, arp
    return {"title": (1, 0, .5, .8, 1, 0), "year": (1, 1, 1, 1, 1, 0), "summer": (0, 0, 0, 0, 0, 0), "october": (1, 1, 1, 1, 1, .8), "hacks": (1, 1, 1, 1, 1, 1), "night": (.0, .5, .6, .8, .5, 1),
            "quote": (1, 1, .6, 1, .7, 0), "november": (0, 0, 0, 0, 0, 0), "peak": (1, 1, 1, 1, 1, .8), "leverage": (1, 1, 1, 1, 1, 1), "agents": (1, 1, 1, 1, 1, .6), "projects": (1, 1, 1, 1, .8, 1),
            "youtube": (1, 1, 1, 1, 1, .8), "persona": (.0, .5, .7, .9, .8, 1), "share": (1, 1, 1, 1, 1, .9)}[id]
def at(id): return CARDS[id]["start"]
def card(t): return next(c["id"] for c in CARDS.values() if c["start"] <= t + 1e-6 < c["start"] + c["dur"])

for b in range(int(round(DUR / B))):
    s = b * B; k, c, h, ba, st, ar = level(card(s)); root, ch = CH[(b // 4) % 4]
    if k:
        put(dry, KICK, s, .95 * k); i = int(s * SR); w = int(.26 * SR); e = min(N, i + w); duck[i:e] = np.minimum(duck[i:e], (.28 + .72 * np.linspace(0, 1, w) ** 1.4)[:e - i])
    if c and b % 2: put(dry, CLAP, s, .3 * c); put(wet, CLAP, s, .08 * c)
    for j in range(4):
        if h: put(dry, HAT, s + j * B / 4 + (.012 if j % 2 else 0), h * (.11 if j == 2 else .045), .25 * (-1) ** j)
    if ba:
        for j, o in ((1, 0), (2, 0), (3, 12 if b % 4 == 3 else 0)):
            f = hz(root - 0 + o); y = lp(saw(f, .16) + .8 * np.sin(2 * np.pi * f * tt(.16)), 520) * env(.16, .004, .2) * np.minimum(1, (0.16 - tt(.16)) / .02); put(music, y, s + j * B / 4, .3 * ba)
    if st and b % 4 in (0, 3):
        for q, m in enumerate(ch): put(music, pluck(m + 12, .6, 3000), s + (B / 2 if b % 4 == 3 else 0), .085 * st, (q - 1.5) * .3); put(wet, pluck(m + 12, .6, 2200), s + (B / 2 if b % 4 == 3 else 0), .05 * st, (1.5 - q) * .3)
    if ar:
        for j in range(4): m = ch[(b * 4 + j * 3) % 4] + 24 + (12 if (b + j) % 5 == 0 else 0); put(music, pluck(m, .25, 4200), s + j * B / 4, .035 * ar, .5 * np.sin(b + j)); put(wet, pluck(m, .25, 3500), s + j * B / 4, .025 * ar, -.5 * np.sin(b + j))

# pads under the three quiet cards
for id, g in (("summer", .05), ("night", .028), ("persona", .028)):
    d = CARDS[id]["dur"]; x = np.zeros((2, int(d * SR)))
    for m in (53, 60, 63, 67, 72):
        for s_ in (0, 1): x[s_] += lp(saw(hz(m), d, .0015 * (1 if s_ else -1)), 900)
    e = np.minimum(1, tt(d) / .5) * np.minimum(1, (d - tt(d)) / .25)
    for s_ in (0, 1): i = int(at(id) * SR); music[i:i + x.shape[1], s_] += x[s_] * e * g; wet[i:i + x.shape[1], s_] += x[s_] * e * g * .6

SCALE = [53, 56, 58, 60, 63, 65, 68, 70, 72, 75, 77, 80, 82, 84, 87]
# year: one tick per day with a contribution, higher for busier days (film: .35s to 2.45s)
days = sorted(M["github"]["days"].items()); mx = max(v for _, v in days)
for i, (_, v) in enumerate(days):
    if v: put(wet, bell(SCALE[int((v / mx) ** .5 * 14)] + 12, .35), at("year") + .35 + 2.1 * i / len(days), .03 + .05 * (v / mx) ** .5, np.sin(i))
# summer: the single contribution gets the only note
put(wet, bell(84, 2.2), at("summer") + 1.5, .3); put(dry, bell(84, 2.2), at("summer") + 1.5, .16)
# november: every day of tokens is a note, louder and higher as usage climbs
tok = M["agents"]["days"]; import datetime as D
d0 = D.date(2026, 9, 24); peak = (D.date.fromisoformat(M["agents"]["peak"][0]) - d0).days
for i in range(peak + 1):
    v = tok.get((d0 + D.timedelta(i)).isoformat(), 0) / M["agents"]["peak"][1]
    if v > .002: s = at("november") + .35 + 3.0 * (min(1, i / (peak + 1)) ** (1 / .92)); put(music, pluck(SCALE[int(min(1, v ** .55) * 14)], .4, 1200 + 7000 * v), s, .08 + .2 * v, .3 * np.sin(i)); put(wet, pluck(SCALE[int(min(1, v ** .55) * 14)] + 12, .3, 3000), s, .05 + .08 * v)
d = 3.75; k = np.linspace(0, 1, int(d * SR)); n = rng.normal(size=len(k)); r = (lp(n, 700) * (1 - k) + hp(n, 1500) * k) * k ** 3 * .2; f = 60 * 2 ** (3 * k ** 2); r += np.sin(2 * np.pi * np.cumsum(f) / SR) * k ** 2 * .12; put(dry, r, at("november") + .1, .8)
put(dry, boom(2.0), at("peak"), .95); put(wet, CLAP, at("peak"), .4)
# leverage: one block bursts into one per tool call
CALLS = round(M["agents"]["claude_code"]["tool_calls"] / M["agents"]["claude_code"]["prompts"])
for i in range(CALLS): put(wet, bell(SCALE[int(rng.integers(6, 15))] + 12, .25), at("leverage") + .95 + 1.3 * (i / CALLS) ** .8, .028, rng.uniform(-.9, .9))
# hackathons: a rising chime as each trophy lights up
for i in (0, 1):
    for j, m in enumerate((80, 84, 87, 92)): put(wet, bell(m, 1.0), at("hacks") + .8 + i * .5 + j * .0625, .11, .4); put(dry, bell(m, 1.0), at("hacks") + .8 + i * .5 + j * .0625, .05, -.3)
# the cursor growing over the frame
for c in list(CARDS.values()):
    if c["id"] in ("peak",): continue
    s = c["start"] if c["start"] else DUR; put(dry, whoosh(.45), s - .3, .07); put(dry, boom(.7), s + .12, .22)

def reverb(x):
    L = int(1.7 * SR); t = np.arange(L) / SR; o = np.zeros_like(x)
    for c in (0, 1):
        ir = rng.normal(size=L) * np.exp(-t / .38) * np.minimum(1, t / .012); ir = lp(ir, 5200); ir /= np.sqrt((ir ** 2).sum())
        X = np.fft.rfft(np.r_[x[:, c], np.zeros(L)]) * np.fft.rfft(np.r_[ir, np.zeros(N)]); y = np.fft.irfft(X, N + L); o[:, c] = y[:N]; o[:L, c] += y[N:N + L]
    return o
mixd = dry + (music + reverb(wet) * .9) * duck[:, None]
mixd = np.tanh(mixd * 1.25) ; mixd *= .89 / np.abs(mixd).max()
with wave.open(str(ROOT / "out/soundtrack.wav"), "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mixd * 32767).astype("<i2").tobytes())
print("ok", DUR, "rms by card", {c["id"]: round(float(20 * np.log10(np.sqrt((mixd[int(c["start"] * SR):int((c["start"] + c["dur"]) * SR)] ** 2).mean()))), 1) for c in CARDS.values()})

# My 2026 in software, as a heat map

What if Spotify Wrapped existed for software engineers? This is mine: a year of GitHub, AI coding agents and YouTube as a 68-second looping film, a 15-page carousel and a web page.

![2026 drawn in glowing heat map blocks](site/preview.jpg)

Every card is a heat map of real data. The blocks give off heat in a WebGL2 shader, and overlapping heat adds up. The square after each headline is a cursor in the next card's colour, and it grows into that card. The last card loops into the first.

## What's here

| Path | What it is |
| --- | --- |
| `site/` | The web page. Plain HTML, CSS and JavaScript, no build step |
| `src/heat.js` | The heat renderer |
| `src/film.js` | The 15 cards: copy, colour and timing |
| `data/metrics.json` | Every number in the film, totals only |
| `scripts/collect.py` | Collects the numbers |
| `scripts/soundtrack.py` | Writes the music |
| `scripts/render.mjs` | Renders the video, frame by frame, in Chrome |

## Run it

Open `index.html` through any local server to play the film in the browser. To render it, you need Node, ffmpeg, Google Chrome and Python with numpy:

```sh
npm ci
mkdir -p out
npm run render                                  # out/arboy-2026-heat-map.mp4
npm run stills                                  # out/cards/*.png
uv run --with pillow scripts/carousel.py        # out/arboy-2026-carousel.pdf
node scripts/player.mjs                         # out/player.html, everything in one file
```

`scripts/collect.py` reads my own accounts and logs, so it needs changes to work for anyone else. A few figures in the copy are typed by hand ("more than double the nine months", "nearly 1 in 4", hackathon facts).

## Where the numbers come from

- **GitHub:** contribution calendar and commits, January 1 to December 27, 2026, US Central time.
- **Tokens:** `ccusage` over local logs, from September 24. 97% of them are cached context being re-read.
- **Prompts, tool calls and subagents:** Claude Code logs only, from October 16.
- **YouTube:** YouTube Studio export, to December 15.

## Credits

Typeface: Anybody, by The Anybody Project Authors, under the SIL Open Font License (`src/fonts`). Product names and logos belong to their owners and are shown only to name them. Not affiliated with Spotify.

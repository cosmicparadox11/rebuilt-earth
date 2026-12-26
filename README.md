# Rebuilt Earth

**A 3D globe of real places that people have rebuilt in 3D. Pick one and walk in.**

### [Open Rebuilt Earth →](https://rebuilt-earth.pages.dev)

Free, no account, nothing to install. Works in any modern browser, best on a computer.

[![The globe, with a mark at every rebuilt place](docs/globe.jpg)](https://rebuilt-earth.pages.dev)

**250 places in 68 countries and territories:** 90 models and 160 scans.

- **3D models** (yellow cubes) are built by hand, in code or with AI: the Taj Mahal, New York, Geneva, Kowloon Walled City in 1989.
- **3D scans** (pink frames) are captured from the real place with photos or lasers: Angkor Wat, the Colosseum, Abu Simbel.

Search by place, country or maker, filter by kind, or press **Take me anywhere**.

## Two places made for this globe

| [Hampi, today and in 1540](https://rebuilt-earth.pages.dev/#hampi/inside) | [Kailasa Temple, Ellora](https://rebuilt-earth.pages.dev/#kailasa/inside) |
|---|---|
| ![The Vitthala temple court at Hampi in 1540](docs/hampi.jpg) | ![Kailasa Temple cut down into the hillside](docs/kailasa.jpg) |
| Walk the ruins, then slide back through the years and watch the city rise from 1336. | The temple cut downwards out of one hillside. Fly over the pit, then walk the court. |

## Made with AI

- **Claude:** this site, Hampi and Kailasa were built with [Claude Code](https://claude.com/claude-code), directed by CosmicParadox.
- **Other makers** used their own tools. For example, [Kowloon Walled City 1989](https://github.com/danyiimp/astra-worlds-2026-kowloon-1989) was built with GPT-6.3 Astra, the [Taj Mahal](https://github.com/wtfdivyanshh/3dtajmahal) with ChatGPT, and [Lisbon by bike](https://github.com/drcollect/bike-lisbon) with Claude.

This is an independent project, not connected to Anthropic or OpenAI.

## Suggest a place

Know a good one, or made one? [Open an issue](https://github.com/cosmicparadox11/rebuilt-earth/issues/new) with the link. It should be a real place, look realistic or close to it, and open in a browser. Scans must be the maker's own. Games with missions or weapons, cartoons and block worlds are left out.

If a place is yours and you want it changed or removed, open an issue too.

## Run it on your computer

You need [Node.js](https://nodejs.org). There is nothing to install or build.

```
git clone https://github.com/cosmicparadox11/rebuilt-earth.git
cd rebuilt-earth
node serve.mjs
```

Then open http://localhost:5178.

| File | What it does |
|---|---|
| `main.js`, `earth.js`, `models.js` | The page, the globe and the marks (three.js) |
| `data/places.js` | Every place, with its maker and link |
| `tools/curated.mjs` | The hand-picked list. Add a line here to add a place |
| `tools/build-data.mjs` | Checks every link and writes `data/places.js`. First save `map/data/cities.json` from [Awesome Slop Cities](https://github.com/zz85/slop-cities) as `tools/slop-cities.json` |
| `places/` | Hampi and Kailasa |

## Credits and rights

Each linked place belongs to its maker and runs from the maker's own site, or from Sketchfab's or SuperSplat's viewer. None of their work is copied here. Sources and licences for everything in this repository are in [CREDITS.md](CREDITS.md).

If you like it, a star helps other people find it.

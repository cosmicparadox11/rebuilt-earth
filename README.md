# Rebuilt Earth

**Walk through 250 real places in 3D, all on one globe.** Ancient temples, lost cities and modern streets, rebuilt by 150 makers around the world.

[![Open the site](https://img.shields.io/badge/Open_the_site-rebuilt--earth.pages.dev-1b3bb8)](https://rebuilt-earth.pages.dev)
[![Places](https://img.shields.io/badge/places-250-ffcf33)](PLACES.md)
[![Makers](https://img.shields.io/badge/makers-150-e0489b)](PLACES.md)
[![Updated every 3 days](https://img.shields.io/badge/updated-every_3_days-2ea44f)](#updates)
[![Stars](https://img.shields.io/github/stars/cosmicparadox11/rebuilt-earth)](https://github.com/cosmicparadox11/rebuilt-earth/stargazers)

[![The globe, with a mark at every rebuilt place](docs/globe.jpg)](https://rebuilt-earth.pages.dev)

## Visit: [rebuilt-earth.pages.dev](https://rebuilt-earth.pages.dev)

Free, no account, nothing to install. Works in any modern browser, best on a computer. Big cities can take a minute or more to load.

## Watch the short video

[![Moving preview of the short video](docs/preview.webp)](https://cdn.jsdelivr.net/gh/cosmicparadox11/rebuilt-earth@main/docs/rebuilt-earth.mp4)

**[▶ Watch it with sound (39 seconds)](https://cdn.jsdelivr.net/gh/cosmicparadox11/rebuilt-earth@main/docs/rebuilt-earth.mp4)**, then **[visit the places yourself](https://rebuilt-earth.pages.dev)**.

Places shown, with thanks to their makers: Kowloon Walled City by [danyiimp](https://github.com/danyiimp/astra-worlds-2026-kowloon-1989), New York by [mrdoob](https://github.com/mrdoob/slop-newyork), Hampi by CosmicParadox, Itsukushima Shrine and Himeji Castle by [satsuki-c6s](https://github.com/satsuki-c6s/ai-3d-japan-scenery), and Lisbon by [drcollect](https://github.com/drcollect/bike-lisbon).

## Go inside

Choose a picture to visit the place.

| [![Kwong Ming Street in Kowloon Walled City, in the rain](docs/kowloon.jpg)](https://rebuilt-earth.pages.dev/#kowloon-1989) | [![A yellow taxi on 5th Avenue, New York](docs/new-york.jpg)](https://rebuilt-earth.pages.dev/#new-york) |
|---|---|
| **Kowloon Walled City, 1989**<br>Made by [danyiimp](https://github.com/danyiimp/astra-worlds-2026-kowloon-1989) | **New York**<br>Made by [mrdoob](https://github.com/mrdoob/slop-newyork) |
| [![The Vitthala temple court at Hampi in 1540](docs/hampi.jpg)](https://rebuilt-earth.pages.dev/#hampi) | [![The great gate of Itsukushima Shrine standing in the sea at sunset](docs/itsukushima.jpg)](https://rebuilt-earth.pages.dev/#itsukushima) |
| **Hampi, today and in 1540**<br>Made by CosmicParadox for this globe | **Itsukushima Shrine, Japan**<br>Made by [satsuki-c6s](https://github.com/satsuki-c6s/ai-3d-japan-scenery) |
| [![Riding a bike across Terreiro do Paço, Lisbon](docs/lisbon.jpg)](https://rebuilt-earth.pages.dev/#bike-lisbon) | [![A gate on the way up to Himeji Castle](docs/himeji.jpg)](https://rebuilt-earth.pages.dev/#himeji) |
| **Lisbon by bike**<br>Made by [drcollect](https://github.com/drcollect/bike-lisbon) | **Himeji Castle, Japan**<br>Made by [satsuki-c6s](https://github.com/satsuki-c6s/ai-3d-japan-scenery) |

**[See all 250 places and their makers →](PLACES.md)**

## What you can do

- **Tell models from scans.** 90 yellow cubes are 3D models, built by hand, in code or with AI. 160 pink frames are 3D scans, captured from the real place with photos or lasers.
- **Search** by place, country or maker, or filter by cities, monuments and ancient sites.
- **Take me anywhere** picks a place for you.
- **Travel in time at Hampi:** slide from 1336 to today and watch the city rise and fall. A colour view shows what survives, what is restored from evidence and what is interpretation.

## Updates

**Updated every 3 days** with new places. Last update: 26 December 2026.

Star or watch this repository to follow along.

## Made with AI

- **Claude:** this site and its Hampi were built with [Claude Code](https://claude.com/claude-code), directed by CosmicParadox.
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
| `tools/build-list.mjs` | Writes [PLACES.md](PLACES.md), the list of places and makers |
| `places/` | Places hosted on the site itself, such as Hampi |

## Credits and rights

**Thank you to the 150 makers.** Each linked place belongs to its maker and runs from the maker's own site, or from Sketchfab's or SuperSplat's viewer. None of their models or code is copied here. The pictures and video clips of their places above were taken from the running sites, whose makers share them under the MIT licence. Every maker is named and linked in [PLACES.md](PLACES.md). Sources and licences for everything in this repository are in [CREDITS.md](CREDITS.md).

If you like it, a star helps other people find it.

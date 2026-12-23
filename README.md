# The River Keeps No Names

Warsaw. December. Five disappearances. One river. An interactive fictional forensic archive for [Day 23 of Advent of AI Slop](https://advent-of-slop.quesma.com/day/23/).

[Open the archive](https://olgaiv39.github.io/advent-of-slop-23-seasonal-thing/)

All people, disappearances, testimony, personal records and investigation documents are invented. The work explores the difference between reconstructing someone’s movements and understanding what they experienced. Read the notices, select any file independently, and leave or skip whenever you choose.

## Sources and interpretation

- Warsaw geography uses generalised riverside and district control points, bridge ordering and transport features from the [Warsaw Tourism Office city map](https://go2warsaw.pl/wp-content/uploads/Mapa-Warszawy.pdf) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL 1.0). The site serves a locally drawn schematic, with coarse fictional markers and reconstructed links. Its bridge glyphs and district-level positions are illustrative.
- The [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) served the selected dates from 12 to 16 December 2023. [Reproducible query](https://archive-api.open-meteo.com/v1/archive?latitude=52.2297&longitude=21.0122&start_date=2023-12-12&end_date=2023-12-16&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,sunrise,sunset&timezone=Europe%2FWarsaw&models=era5_land). The snapshot was retrieved 23 December 2026. Requested coverage was Warsaw (52.2297° N, 21.0122° E). The returned ERA5-Land grid cell was 52.199997° N, 21.0° E. Daily min/max temperatures are estimates in °C, derived from Copernicus Climate Change Service ERA5-Land data. Sunrise and sunset are astronomical estimates formatted in CET (UTC+01:00). The stored snapshot extracts these fields and derives daylight duration in minutes. Values are attributed to [Open-Meteo and its upstream providers](https://open-meteo.com/en/license) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sunset constrains a broad daylight window, subject to cloud, terrain, street lighting and camera settings. The winter images are original fictional illustrations.
- [IMGW historical data](https://danepubliczne.imgw.pl/), [IMGW Hydro](https://hydro.imgw.pl/) and [Warsaw Open Data](https://dane.um.warszawa.pl/) were reviewed. No station or water-level measurements are incorporated. The requested ERA5-Land fields for precipitation, snowfall and wind came back null and were omitted.
- The agency clock offsets and all individual records are part of the fiction. The assessment uses authored dependencies, explicit links, cited records, chronology and a confidence rubric. It is an educational narrative, and its feedback is qualitative.

## Privacy and media

The application uses no analytics, accounts, API keys, runtime inference, sensor permissions or remote data queries. The archive observes only document opens, file visits and decision changes inside the app. LocalStorage keeps progress, working notes and the language choice. Methods offers complete local deletion. Sound is opt-in and synthesised with Web Audio. Original river and case imagery was created with the built-in ImageGen tool from winter Warsaw reference and original scene prompts.

## Development

Built with OpenAI Codex (GPT-6) and the official Quesma template. The verification harness uses TypeScript, Vite, Node’s model test runner and Playwright Chromium on GitHub Actions. Exact session token totals were unavailable.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

Serve the production files and run `node tests/browser.cjs` with Playwright available and `PLAY_URL` set to the served URL. The Pages workflow builds on pushes to `main`.

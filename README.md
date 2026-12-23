# The River Keeps No Names

Warsaw. December. Five disappearances. One river. An interactive fictional forensic archive for [Day 23 of Advent of AI Slop](https://advent-of-slop.quesma.com/day/23/).

[Open the archive](https://olgaiv39.github.io/advent-of-slop-23-seasonal-thing/)

All people, disappearances, testimony, personal records and investigation documents are invented. The work explores the difference between reconstructing someone’s movements and understanding what they experienced. Read the notices, select any file independently, and leave or skip whenever you choose.

## Sources and interpretation

- Warsaw geography uses generalised riverside and district control points, bridge ordering and transport features from the [Warsaw Tourism Office city map](https://go2warsaw.pl/wp-content/uploads/Mapa-Warszawy.pdf) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL 1.0). The site serves a locally drawn schematic, with coarse fictional markers and reconstructed links. Its bridge glyphs and district-level positions are illustrative.
- The [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) served the selected dates from 12 to 16 December 2023. [Reproducible query](https://archive-api.open-meteo.com/v1/archive?latitude=52.2297&longitude=21.0122&start_date=2023-12-12&end_date=2023-12-16&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,sunrise,sunset&timezone=Europe%2FWarsaw&models=era5_land). The snapshot was retrieved 23 December 2026. Requested coverage was Warsaw (52.2297° N, 21.0122° E). The returned ERA5-Land grid cell was 52.199997° N, 21.0° E. Daily min/max temperatures are estimates in °C, derived from Copernicus Climate Change Service ERA5-Land data. Sunrise and sunset are astronomical estimates formatted in CET (UTC+01:00). The stored snapshot extracts these fields and derives daylight duration in minutes. Values are attributed to [Open-Meteo and its upstream providers](https://open-meteo.com/en/license) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sunset constrains a broad daylight window, subject to cloud, terrain, street lighting and camera settings. The winter images are original fictional illustrations.
- Selected hours on 13 December (14:00–15:00 CET) and 15 December 2023 (21:00–23:00 CET) were acquired on 23 December 2026 from [Open-Meteo's Copernicus ERA5 reanalysis query](https://archive-api.open-meteo.com/v1/archive?latitude=52.2297&longitude=21.0122&start_date=2023-12-12&end_date=2023-12-16&hourly=precipitation,snowfall,wind_speed_10m,wind_direction_10m,cloud_cover&timezone=Europe%2FWarsaw&models=era5). The returned 0.25° grid cell is 52.25° N, 21.0° E. Precipitation (mm water equivalent) and snowfall (cm) refer to the preceding hour. Wind speed (km/h) and direction (degrees) at 10 m and total cloud cover (%) are estimates at the listed hour. These values contextualise light and weather claims at district scale. They cannot establish street conditions at an exact minute. Adapted from [Open-Meteo and its upstream providers](https://open-meteo.com/en/license) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The [IMGW-PIB Warszawa-Okęcie 2023 hourly SYNOP archive](https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_meteorologiczne/terminowe/synop/2023/2023_375_s.zip) was acquired on 23 December 2026. Station 352200375 (WMO 12375) is at 52°09′46″ N, 20°57′40″ E. The selected records are 13 December at 13:00 and 14:00 UTC and 15 December at 20:00, 21:00 and 22:00 UTC. The display also shows CET (UTC+01:00). The snapshot extracts independent airport observations of automatic horizontal visibility (WIDA, m), local wind speed (FWR, m/s) and wind direction (KRWR, degrees) from the published [column schema](https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_meteorologiczne/terminowe/synop/s_t_format.txt). They indicate conditions at the station and cannot resolve visibility of a particular person. Reused under the [IMGW-PIB public-data terms](https://danepubliczne.imgw.pl/regulations). Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy. Dane Instytutu Meteorologii i Gospodarki Wodnej – Państwowego Instytutu Badawczego zostały przetworzone.
- The [IMGW 2023 daily hydrological archive](https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_hydrologiczne/dobowe/2023/), [IMGW Hydro](https://hydro.imgw.pl/), [Warsaw Open Data](https://dane.um.warszawa.pl/) and the ERA5-Land snow-depth field were reviewed. River levels and snow depth do not bear on the fictional claims tested here and are omitted. None of the photographs represents a weather observation.
- The agency clock offsets and all individual records are part of the fiction. The assessment uses authored dependencies, explicit links, cited records, chronology and a confidence rubric. It is an educational narrative, and its feedback is qualitative.

## Privacy and media

The application uses no analytics, accounts, API keys, runtime inference, sensor permissions or remote data queries. The versioned local log records deliberate actions in the archive by sequence. App rendering, language switches and reloads create no reading events. Earlier working files and assessments remain usable after migration. Older aggregate counters are excluded from behavioural claims. Methods offers permanent deletion of both the current and legacy local save. Sound is opt-in and synthesised with Web Audio. Original river and case imagery was created with the built-in ImageGen tool from winter Warsaw reference and original scene prompts.

## Beyond the Archive

The optional documentary page is available directly from Methods & Sources, independently of case progress. It contains organisation-level links to [ITAKA family support](https://zaginieni.pl/szukasz-pomocy/porozmawiaj-ze-specjalista/) ([English contact page](https://zaginieni.pl/contact/)) and [Polish Police reporting guidance](https://policja.pl/pol/aktualnosci/223688%2CMartwisz-sie-ze-twoja-najblizsza-osoba-sie-zgubila-Nie-czekaj-zglos-jej-zaginiec.html), verified on 23 December 2026. It contains no identifiable real cases. The project is unaffiliated with the linked organisations.

## Development

Built with OpenAI Codex (GPT-6) and the official Quesma template. The verification harness uses TypeScript, Vite, Node’s model test runner and Playwright Chromium on GitHub Actions. Exact session token totals were unavailable.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

Serve the production files and run `node tests/browser.cjs` with Playwright available and `PLAY_URL` set to the served URL. The Pages workflow builds on pushes to `main`.

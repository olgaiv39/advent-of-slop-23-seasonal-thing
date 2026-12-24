# The River Keeps No Names

Warsaw. December. Five disappearances. One river. An interactive fictional forensic archive for [Day 23 of Advent of AI Slop](https://advent-of-slop.quesma.com/day/23/).

[Open the archive](https://olgaiv39.github.io/advent-of-slop-23-seasonal-thing/)

All people, disappearances, testimony, personal records and investigation documents are invented. The work explores the difference between reconstructing someone’s movements and understanding what they experienced. Read the notices, select any file independently, and leave or skip whenever you choose.

## Sources and interpretation

- [Geography, weather data and limits of interpretation](docs/sources.md)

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

## Docker

Run `docker compose up --build` to serve the production build locally. See the [Docker guide](docs/docker.md) for the port, development and validation commands.

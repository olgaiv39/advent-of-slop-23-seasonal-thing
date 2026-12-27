# Development

**CI profile** Interactive

Use Node from `.nvmrc` and pnpm from `package.json` (pnpm@11.5.2). Install dependencies with `pnpm install --frozen-lockfile`. Use `pnpm dev` for local work and `pnpm build` for the production bundle. The build already includes the TypeScript check.

## Checks

- `pnpm run test`

CI validates the compiled HTML, repository-relative entry assets, Advent badge and social preview. Browser checks use Playwright 1.58.2 and the hosted Ubuntu Chrome build (the runner version is logged) at the GitHub Pages repository subpath. Browser checks cover 1440 × 900 and 390 × 844.
- `CAPTURE=1 PLAY_URL="$url" node tests/browser.cjs`

To run the smoke test locally, install `playwright@1.58.2` with npm in a temporary directory, run its `playwright install chromium`, and set `NODE_PATH` to that directory’s `node_modules`. Build the site, copy `dist` into a directory named `advent-of-slop-23-seasonal-thing` under the HTTP server root, and run `node scripts/ci-browser.cjs http://127.0.0.1:4173/advent-of-slop-23-seasonal-thing/`. Set `VITE_SITE_URL` to the canonical Pages URL when building for release.

## Archive checks

The model suite uses synthetic archives and storage doubles. The browser journey uses separate disposable contexts for native storage events, errors and recovery. Archive fixtures and recovery screens are excluded from screenshot captures.

The two local keys are `river-archive-v2` and `river-archive-v1`. Loads keep original bytes until an authorized repair is committed. A migration verifies the current checkpoint before removing the legacy copy. A retained legacy copy or incomplete deletion is visible in the archive. Guarded writes detect observed external changes. Local storage does not provide an atomic compare-and-set between tabs.

The archive decoder and writer apply an 8 Mi UTF-16 code-unit processing ceiling in addition to the browser’s quota. The app preserves the prior checkpoint when a write exceeds either limit. The limit never trims a note or an event sequence.

## Review and release

Open a pull request targeting main. Initial topic-branch pushes run the build and model checks. Full browser checks run on pull requests, manual CI, deployment builds and reruns of topic-branch CI. CI evidence is attached to the workflow run. Use the manual CI audit input when reviewing pnpm advisories.

The owner merges after review. Publish runs the shared validation, uploads the tested artifact and deploys from main. The dependent verification job checks the expected release SHA and critical asset hashes after a bounded propagation period. If live verification fails after deployment succeeded, inspect the Pages URL and release marker in the verification log before retrying Publish. Checkout and validation use read-only permissions. The production URL is [The River Keeps No Names](https://olgaiv39.github.io/advent-of-slop-23-seasonal-thing/).

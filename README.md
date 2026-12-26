# ascii

ASCII art generator. React + TypeScript + Tailwind CSS on [Vite+](https://viteplus.dev).

## Scripts

| Command           | What it does                                   |
| ----------------- | ---------------------------------------------- |
| `bun run dev`     | Start the dev server                           |
| `bun run build`   | Type-check and build for production            |
| `bun run preview` | Serve the production build                     |
| `bun run check`   | Format check, lint and type-check (`vp check`) |
| `bun run test`    | Run the unit and browser tests once            |
| `bun run fmt`     | Format everything (Oxfmt)                      |
| `bun run lint`    | Lint (Oxlint)                                  |

## Browser tests

`src/**/*.browser.test.tsx` run in headless Chromium, and `src/frameWorker.browser.test.tsx` also runs in Firefox. Install both once with `bunx playwright install --only-shell chromium firefox`.

## Git hooks

Managed by [lefthook](https://lefthook.dev), installed on `bun install`.

- **pre-commit**: `vp check --fix` on staged files, fixes re-staged
- **pre-push**: `vp check` and all tests on the whole project
- **commit-msg**: enforces Conventional Commits

# SmartPantry

A client-side web app for keeping track of what's in your pantry: inventory
items, quantities, expiration dates, and diet profiles. It turns that pantry
into recipe suggestions, lets you save recipes into collections, builds
shopping lists, and can generate recipes with an AI "Sous Chef" service.

All data is stored locally in the browser, so the app runs without an account
or a database of its own.

## Tech stack

- **Framework** — [Vue 3](https://vuejs.org/) (Composition API, `<script setup>`)
- **Language** — [TypeScript](https://www.typescriptlang.org/)
- **Build tool** — [Vite](https://vite.dev/)
- **Routing** — [Vue Router](https://router.vuejs.org/)
- **Barcode scanning** — [Quagga2](https://github.com/ericblade/quagga2)
- **Persistence** — browser `localStorage` through a typed storage layer
- **Recipe data** — [Spoonacular REST API](https://spoonacular.com/food-api)
- **AI recipes** — a Sous Chef backend service, proxied at `/api` in development
- **Testing** — [Vitest](https://vitest.dev/)
- **Linting & formatting** — ESLint, oxlint, Prettier

## Usage

Requires Node.js 22.18+ (or 24.12+), npm, and — for the Sous Chef feature — a
Rust toolchain.

### Quick start (script)

```sh
./scripts/dev.sh
```

That's all you need: the script starts everything, so once it is running just
open http://localhost:5173 in your browser. Press Ctrl+C in the terminal to
stop it.

The script:

- opens a dashboard with a fixed header and a bordered box per process, each
  showing only its latest output lines, with runner messages (`[INFO]`,
  `[WARN]`, …) as captions just above the boxes;
- stops if npm or the project dependencies are missing;
- warns if `VITE_SPOONACULAR_API_KEY` is not set in `.env`;
- builds and starts the recipe-generator from `../recipe-generator`
  (override with `RECIPE_GENERATOR_DIR`), falling back to its `--test` mock
  provider when Gemini is not configured;
- starts Vite at http://localhost:5173 and stops both processes on Ctrl+C.

Set `SMARTPANTRY_PLAIN=1` to stream both logs in-line instead of using the
dashboard. The runner needs only bash and standard POSIX-ish tools already
present on Linux and macOS (`sed`, `tr`, `fold`, `tput`, `mktemp`, …) — no
tmux or extra packages — and is written to work with the stock Bash 3.2 on
macOS.

### Manual

```sh
# terminal 1 — frontend
npm install
npm run dev
```

```sh
# terminal 2 — recipe-generator for Sous Chef
cd ../recipe-generator
cargo run -- --test   # drop --test and set GEMINI_API_KEY for live recipes
```

Without the recipe-generator, everything except Sous Chef still works. Recipe
search needs a Spoonacular key: copy `.env.example` to `.env` and set
`VITE_SPOONACULAR_API_KEY`.

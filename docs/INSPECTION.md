# Passwordr: Phase 1 inspection report and plan

> **Status: historical.** This is the Phase 1 report written before any code changed. It describes the original
> Replit prototype and the plan for rebuilding it. For the system as it is now built, see
> [`ARCHITECTURE.md`](ARCHITECTURE.md). For places where the implementation departed from this plan, see
> [As built](#as-built-differences-from-the-plan) at the end.

## Context
Passwordr was prototyped on Replit. The goals of the rebuild were to:
1. document how the prototype works;
2. replace its homemade strength heuristic with zxcvbn plus an honest classical and quantum attack model;
3. use a CSPRNG for all generation;
4. remove Replit so the app can be self-hosted.

This file holds the Phase 1 findings and the plan for Phases 2–4.

Decisions taken at the end of Phase 1: **fully static** (no server, database, OpenAI, API keys or analytics) and
**self-hosted fonts** (Inter and JetBrains Mono through Fontsource).

---

## Phase 1 findings

### 1. Project map
- **Stack:** TypeScript, React 18, Vite 7, Tailwind 3 with shadcn/ui (Radix), wouter, TanStack Query and framer-motion. Backend: Express 4 bundled with esbuild, plus Drizzle ORM on Neon serverless Postgres. Also uses the OpenAI SDK through Replit's AI proxy. Package name is still `rest-express`.
- **Scripts:** `dev` = `tsx server/index.ts`, which runs Express with Vite middleware. `build` = `script/build.ts`, which runs Vite for the client into `dist/public` and esbuild for the server into `dist/index.cjs`. `start` = `node dist/index.cjs`. `check` = `tsc`. `db:push` = drizzle-kit. There is **no test runner, no linter and no pinned Node version**.
- **Entry points:** `server/index.ts` (server) and `client/index.html` → `client/src/main.tsx` → `App.tsx`. Routes are `/` (Home) and `/analytics`.
- **Strength logic:** `server/password-analyzer.ts` → `analyzePassword()`.
- **Generation logic:**
  - `generateStrongPasswords()` and `generatePassphrases()` in the same file.
  - `generateAIExamples()` in `server/routes.ts`, which asks GPT for "strong memorable passwords".
- **UI:** `client/src/pages/home.tsx` (628 lines: input, meter, factors, suggestions, example generator, educational section) and `client/src/pages/analytics.tsx`. The shadcn components live in `client/src/components/ui/`.
- **Shared types:** `shared/schema.ts`, which holds the Zod API schemas and the Drizzle tables `evaluation_metrics` and `api_keys`.

### 2. How strength is calculated now, and its weaknesses
`analyzePassword()` builds an additive score from 0 to 100:
- **Length:** +0, +10, +20 or +30, measured against a "risk level" threshold of 8, 12 or 16 characters.
- **Character classes:** lower, upper and digit add 1 each, a symbol adds 1.5, and the total is multiplied by 10.
- **Penalties:** a common password costs 40. A common word, a keyboard pattern, an email or a phone number cost 15 each. Repeats, sequences and dates cost 10 each.
- **Entropy bonus:** +15 if entropy is above 60, +5 if above 40.
- **"Entropy":** computed as `length × log2(charset)`, the naive upper bound, where charset is 26, 52, 62 or 94.

Weaknesses:
- **Tiny lists.** It knows about 45 common passwords and about 45 words. It has no real dictionary, names, surnames or English word frequency list.
- **Leet handling is crude.** It uses a single fixed map (for example `1→i`, never `l`), so "P@ssw0rd!" de-leets to "passwordi". That isn't on the list, so the password only loses 15 points as a "common word".
- **Keyboard patterns** are about 20 fixed substrings. It doesn't detect keyboard spatial walks in general.
- **Dates are missed inside text.** The regexes use `\b`, so `john1990` or `alice010190` are not detected (there is no word boundary between a letter and a digit).
- **Repeats** are only runs of one character (`aaa`). Repeated blocks such as `abcabc` or `lovelove` are not caught.
- **Scores are not comparable.** The score is an arbitrary sum, not an estimate of guesses. The "risk level" changes the label but not the actual guessability.
- **The entropy is inflated.** `P@ssw0rd!` is reported as about 59 bits.
- **No crack time.** `crackTime` exists in the schema but is never computed. There is no attacker model and no quantum model.
- **Generators use `Math.random`** (7 call sites, server/password-analyzer.ts:371-405) and the entropy is very low:
  - The "strong password" generator picks 2 of 24 words, a number from 100 to 999 and 1 of 11 symbols. That is about 22.5 bits.
  - The passphrase generator picks 4 words from a 60-word list (which contains "cosmic" twice), one of 4 separators and a number from 0 to 99. That is about 32 bits in total. The code reports 30 bits because it leaves out the separator; that undercount is small. The real problem is that ~32 bits is far too low for a passphrase.
  - The AI path produces LLM-written passwords, which are not random at all.

### 3. Replit dependencies
| Item | Location |
|---|---|
| `.replit` (modules nodejs-20 and postgresql-16, port 5000→80, autoscale deploy, agent integrations `javascript_mem_db` and `javascript_openai_ai_integrations`) | repo root. It is tracked by git even though `.gitignore` lists it |
| `replit.md` (Replit agent doc) | repo root |
| `replit.nix` | **not present** (only listed in .gitignore) |
| `@replit/vite-plugin-runtime-error-modal` (always on), `@replit/vite-plugin-cartographer` and `@replit/vite-plugin-dev-banner` (the dev banner script) | package.json devDeps and vite.config.ts:4-20 |
| `REPL_ID` environment variable gate | vite.config.ts:11 |
| Replit AI Integrations proxy: `AI_INTEGRATIONS_OPENAI_BASE_URL` and `AI_INTEGRATIONS_OPENAI_API_KEY` | server/routes.ts:13-17 |
| Replit-provisioned Postgres (Neon over WebSocket) through `DATABASE_URL` | server/storage.ts, drizzle.config.ts |
| Hard-coded port 5000 with the comment "other ports are firewalled", host 0.0.0.0 and `reusePort` | server/index.ts:83-97 |
| Replit-template leftovers: `script/build.ts` allowlist, `server/vite.ts` (`allowedHosts: true`, `nanoid`, which is only a transitive dep), Google Fonts block in index.html | various |
| Replit DB, Object Storage, Auth, `REPLIT_*`, `REPL_SLUG`, `*.replit.app` and `*.repl.co` URLs | **none found** |

### 4. Privacy: where the password goes today
- **It is sent to the server** in plain JSON: `POST /api/evaluate {password}`. `POST /api/examples` also sends the full password, even though the server only uses its length.
- **It is logged.** The request logger in `server/index.ts:36-60` writes the **full JSON response** of every `/api` call to stdout. This means:
  - the `/api/examples` logs contain the generated passwords in plain text;
  - the `/api/evaluate` logs contain factor text such as `Contains common word: "monkey"`, which is a substring of the user's password.
- **It goes to a third party.** OpenAI (through Replit) receives the length, score, entropy and the factor messages, including that matched word.
- **It is stored as metadata.** Each evaluation's length, score, label and risk level go into Postgres for `/analytics`. The password itself is not stored.
- **Not in URLs or analytics scripts.** localStorage holds only the theme. `express.json` keeps `rawBody` (the password) on the request object, but only in memory.
- **Other issues:**
  - The error handler responds and then rethrows, so one error crashes the process.
  - Google Fonts gives away the visitor's IP and referrer (not the password).
  - The input has `autoComplete="off"` but no `spellCheck={false}` or password-manager ignore hints.

---

## Plan

### Libraries
- `@zxcvbn-ts/core`, `@zxcvbn-ts/language-common` and `@zxcvbn-ts/language-en` (MIT). The dictionaries are loaded with a lazy `import()` the first time a password is checked, so the main bundle stays small.
- **EFF large wordlist** (7,776 words, CC BY 3.0 US). It will be bundled in `client/src/generator/eff_large_wordlist.txt`, imported with `?raw` and credited in the README and the UI footer.
- **Dev tools:** `vitest` and `@vitest/coverage-v8`, plus `eslint` with `typescript-eslint` and `eslint-plugin-react-hooks`, and `@fontsource/inter` and `@fontsource/jetbrains-mono`.

### Phase 2: strength engine (`client/src/strength/`, pure TypeScript with no React)
- **`config.ts`** is the single source for all numbers, each with a comment giving its source or assumption:
  - `ATTACKER_SCENARIOS`, in guesses per second:
    - online throttled: 10/h (NIST 800-63B style rate limiting);
    - online unthrottled: 10/s;
    - offline slow hash (bcrypt or argon2): 1e4/s;
    - offline fast hash (MD5 or SHA-1 on a GPU cluster): 1e11 to 1e12/s, shown as a range (based on hashcat benchmarks × cluster size).
  - `QUANTUM`: a hypothetical oracle rate shown as a low–high range, labelled "hypothetical", plus a parallel machine count M with a sqrt(M) speedup note.
  - `RATING_THRESHOLDS`: 64, 100 and 128 bits.
- **`estimate.ts`** contains `async analyze(password, userInputs?)`. It initialises zxcvbn once and returns:
  - `score`, `guesses`, `guessesLog10`, `sequence` (the matched patterns), `feedback`;
  - `bits = log2(guesses)`;
  - `naiveUpperBoundBits` (charset^length, labelled as an upper bound).
- **`crackTime.ts`** gives the time for each scenario as `guesses / rate`. The fast-hash scenario returns a min–max pair. It also has a human-readable duration formatter.
- **`quantum.ts`** covers both quantum algorithms:
  - **Grover:** iterations ≈ (π/4)·√guesses, `pqBits = bits/2`, and a time range from the configured oracle rates, divided by √M.
  - **Shor:** returns a fixed `shorNote` saying Shor's algorithm attacks RSA and ECC, not password hashes or symmetric secrets, so no Shor time is given.
- **`rating.ts`** turns bits into a classical rating and a post-quantum rating using the thresholds in config.
- **UI:** `home.tsx` gets refactored into smaller components:
  - `StrengthResult` with classical and quantum cards side by side;
  - a table of attacker scenarios;
  - a list of matched patterns;
  - a collapsible "How we calculate this" explainer that covers the caveats.

  The "risk level" selector is removed because it changed only the label, not the real guessability.

### Phase 3: generators (`client/src/generator/`)
- **`rng.ts`**: `randomInt(n)` takes `Uint32` values from `crypto.getRandomValues` and rejects any value ≥ `floor(2^32/n)·n` to avoid modulo bias. The RNG source can be injected so tests can mock it.
- **`charset.ts`**: works out the length as `ceil(target / log2(|charset|))`. Options exclude ambiguous characters (`Il1O0o`, and so on) or symbols, and the length is recomputed each time. It guarantees nothing that would reduce entropy; there is no "must contain one of each" rule.
- **`passphrase.ts`**: uses EFF words, word count = `ceil(target / log2(7776))`, an optional separator, capitalisation and digits. Any entropy the options add is counted only if it is chosen at random.
- **`strengthen.ts`** creates variants of the user's input (a random EFF word inserted, random characters appended, and so on, all from the CSPRNG). It scores each variant with `analyze()` and **shows only those whose zxcvbn bits reach the target**, along with the note "a fresh random password is better than a modified memorable one."
- **UI:** a target-entropy slider (default 128), a mode tab, option toggles, and a card for each suggestion showing entropy, the classical and PQ badges, and a copy button.
- **Design decision: which entropy to show for generated output.** It will show the **generator entropy** (exact, because we know the process) as the headline figure and the zxcvbn estimate next to it. zxcvbn's brute-force model assumes about 3.3 bits per character, so it badly underrates true random strings. A random 128-bit, 20-character password would otherwise appear as only about 66 bits.

### Phase 4: remove Replit and make it static
- **Delete:**
  - `.replit`, `replit.md`, `drizzle.config.ts`, `script/build.ts`;
  - everything in `server/`, `shared/schema.ts` (the UI types move into `client/src`), `client/src/lib/queryClient.ts` and `client/src/pages/analytics.tsx`;
  - the Google Fonts links.
- **Remove these dependencies:** `@replit/*`, express (and its session, passport and memorystore packages), pg, connect-pg-simple, `@neondatabase/serverless`, drizzle-orm/kit/zod, openai, ws, bufferutil, tsx, esbuild, `@tanstack/react-query`, `@tailwindcss/vite` (unused v4), and the server `@types/*` packages.
- **`vite.config.ts`:** plain React plugin. `server` and `preview` read `PORT` (default 3000) and `HOST` (default `localhost`; set `HOST=0.0.0.0` in Docker or a container). A small build-only plugin injects the CSP `<meta>`, because Vite's dev HMR needs inline script.
- **Scripts:** `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `start` (alias for preview), `test` (vitest run), `lint` and `typecheck`. Rename the package to `passwordr`. Pin `.nvmrc` to `22` and set `"engines": {"node": ">=22"}`.
- **Add `.env.example`** with `PORT` and `HOST`, plus `VITE_ENABLE_HIBP=false` as the build default.
- **CSP:** `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.pwnedpasswords.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  - `style-src` needs `'unsafe-inline'` because Radix and framer-motion set inline styles.
  - `frame-ancestors` only works as a header, so it goes only in `public/_headers` (Netlify and Cloudflare Pages) and `nginx.conf`.
  - Those files also set `Cache-Control: no-store` on HTML, `Referrer-Policy: no-referrer` and `X-Content-Type-Options`.
- **Password field:** `autoComplete="off"`, `spellCheck={false}`, `autoCapitalize="off"`, `autoCorrect="off"`, and `data-1p-ignore` / `data-lpignore`. It stays out of forms and URLs, and passwords are never logged with `console.*`.
- **HIBP (optional, off by default):** a clearly labelled toggle. It computes SHA-1 with `crypto.subtle` and sends only the 5-character prefix to `api.pwnedpasswords.com/range/` with `Add-Padding: true`. The suffix is compared locally.
- **Deployment and CI:**
  - `Dockerfile`: multi-stage, `node:22-alpine` builds, then `nginx:alpine` serves on 8080 with the CSP headers.
  - `.github/workflows/ci.yml`: `npm ci`, then lint, typecheck, test and build.
- **README.md rewrite:** what the tool does, how to run it locally, how to deploy (static hosts, Docker), and the methodology and limitations, including the zxcvbn caveats, the hypothetical quantum rates, √M parallelism and the Shor scope.
- **Keep:** `attached_assets/` (your PRD), `design_guidelines.md` (generic design notes, not Replit-specific) and the unused shadcn ui components (pruning them is out of scope; they get tree-shaken).

### Tests (`client/src/**/*.test.ts`, vitest)
- **Weak passwords score low:** `password`, `P@ssw0rd!`, `qwerty123`, `19901231`, `aaaaaaaaaa` and `abcabcabc` all get zxcvbn score ≤ 1 and bits < 40.
- **Random output scores high:** a 128-bit generated password and a passphrase both get score 4.
- **Grover:** `pqBits === bits/2`, and √M scaling works.
- **Shor:** `shorNote` is present and no Shor time field exists.
- **Rating thresholds:** checked at exactly 63.9, 64, 100 and 128 bits.
- **Generators:**
  - output length and word count reach the target, and the computed entropy is ≥ the target;
  - only the injected RNG is called, and a spy confirms `Math.random` is never called;
  - rejection sampling: a mocked RNG returning values ≥ the limit forces a redraw, and a chi-square check over many draws shows no bias.
- **Strengthen:** every returned variant reaches the target.
- **Privacy:** no `fetch` call happens during analysis or generation, checked with a mock.

### Branch and commits
Branch `self-host-zxcvbn`. Commits:
1. `docs: add Phase 1 inspection notes` (`docs/INSPECTION.md` = this report)
2. `add strength engine`
3. `add CSPRNG generators`
4. `rewire UI to client-side engine`
5. `remove Replit and server; static build`
6. `CSP, HIBP option`
7. `docs/CI/Docker`

### Open questions and uncertainties
- **Quantum oracle rates.** I will use a hypothetical range of about 1e3 to 1e6 Grover iterations per second for a fast hash and say clearly in the UI that it is speculative. No such machine exists.
- **HOST default.** I will use `localhost` for dev safety rather than `0.0.0.0`. Docker uses nginx anyway.
- **Bundle size.** The zxcvbn-ts English and common dictionaries are about 1.5 MB uncompressed. They are lazy-loaded with a "Loading dictionaries…" state. A Web Worker can come later if typing feels slow.
- **Fetching the wordlist.** Downloading the EFF wordlist needs network access during implementation, from eff.org. I'll check its SHA-256 and confirm the 7,776-line count.

## Verification
1. `npm ci && npm run lint && npm run typecheck && npm test`, reporting the pass and fail counts exactly.
2. `npm run build`. Check that `dist/` has no `server` files, and grep the bundle for `replit`, `Math.random` and `fonts.googleapis`.
3. `npm run preview`, then open the page in a browser and take screenshots of the strength result (classical and quantum side by side) and the generators. Use the devtools Network tab to confirm no request carries the password; with HIBP on, only `/range/XXXXX` should go out.
4. `docker build` and `docker run -p 8080:8080`, then `curl -I` to check the CSP and `no-store` headers.

---

## As built: differences from the plan

Phases 2–4 were implemented on the `self-host-zxcvbn` branch. Everything in the plan above shipped, except for the
differences below.

| Planned | As built | Why |
| --- | --- | --- |
| Throttled online rate noted as "the zxcvbn figure" | 10/hour kept, but the comment now says zxcvbn's default is 100/hour | zxcvbn-ts actually uses 100/hour; 10/hour is a stricter NIST-style rate limit |
| `VITE_ENABLE_HIBP=false` as the build default | The toggle is shown by default but always starts **off**; `VITE_ENABLE_HIBP=false` removes it from the build | Keeps the requested opt-in check discoverable without ever running it unasked |
| `@fontsource/inter`, `@fontsource/jetbrains-mono` | `@fontsource-variable/*` | A single variable font file per subset |
| `@vitest/coverage-v8` | Not added | Not needed for the requested checks |
| A separate check that the CSP copies match | `security-headers.test.ts` (part of `npm test`) | The test suite already runs in CI |
| Strengthen: "show only variants whose zxcvbn bits reach the target" | Credited bits = min(zxcvbn(variant), zxcvbn(original) + added random bits), and that must reach the target | Never credits more randomness than was added, nor more than zxcvbn allows |
| Generator entropy as the headline for generated output | As planned. Measured: zxcvbn gives about 66 bits for a random 131-bit password and 190–200 bits for a 129-bit EFF passphrase | Confirms the plan's reasoning: zxcvbn can't infer the generating process |
| Vite default asset inlining | `assetsInlineLimit: 0` | The browser check showed a small font subset inlined as `data:`, which `font-src 'self'` blocked |
| Reuse the existing input markup | The show/hide button is wrapped in a positioned `div` | The theme's `hover-elevate` forces `position: relative`, which put the button below the field (a bug the prototype also had) |
| nginx `log_format` inside `server {}` | Moved to the `http` level | nginx refuses `log_format` inside a server block |
| `tailwind.config.ts` with `require()` plugins | ESM imports | Needed to pass ESLint |
| `.nvmrc` pinned to 22 (Phase 4 plan) | `.nvmrc` = 24 (current LTS), `engines` ≥ 22.12 | Matches the Vitest 5 and ESLint 10 engine ranges |

### Verification results
- `npm ci && npm run lint && npm run typecheck && npm test && npm run build` passes: 62 tests.
- **Headless Chrome against the production build:**
  - Checking, all three generator modes and the explainer work.
  - No request went to another origin or contained a password.
  - No CSP violations.
- **Docker image:** serves the CSP and security headers, `no-store` on HTML and immutable caching on assets, with
  an SPA fallback.
- **GitHub Actions CI** (`check` and `docker` jobs) passed on the pull request.
- **Not yet tested:** the Have I Been Pwned check against the live API. It is unit-tested with a mocked `fetch`.

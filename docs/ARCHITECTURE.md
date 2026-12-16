# Architecture

Passwordr is a **static, client-only** React app. There is no backend: checking a password, generating new ones,
and the optional breach check all run in the visitor's browser. The build output (`dist/`) is plain HTML, JS, CSS
and font files that any static host or the bundled nginx container can serve.

For how the project got here (the original Replit prototype with an Express/Postgres/OpenAI backend), see
[`INSPECTION.md`](INSPECTION.md).

## Overview

```mermaid
flowchart LR
  subgraph Browser
    UI["React UI<br/>pages/home.tsx"]
    S["strength/<br/>zxcvbn-ts + attacker models"]
    G["generator/<br/>CSPRNG generators"]
    H["lib/hibp.ts<br/>(opt-in)"]
    D[("zxcvbn dictionaries<br/>lazy-loaded chunks")]
    W[("EFF wordlist<br/>bundled")]
    UI --> S
    UI --> G
    UI -. "toggle on + Check" .-> H
    S --> D
    G --> W
    G --> S
  end
  H -- "GET /range/&lt;5 hex chars&gt;" --> HIBP["api.pwnedpasswords.com"]
  Host["Static host / nginx"] -- "HTML, JS, CSS, fonts" --> Browser
```

The **only** request that can carry anything derived from a password is the optional Have I Been Pwned range
query. It sends 5 hex characters of a SHA-1 hash, and only after the user turns it on. The Content-Security-Policy
lets the page contact its own origin and that one API, nothing else.

## Source layout

| Path | Role |
| --- | --- |
| `client/index.html` | Entry HTML. The build adds the CSP `<meta>` tag. |
| `client/src/main.tsx`, `App.tsx` | Bootstraps React, fonts, theme, toasts and the router (`/` plus a 404 page). |
| `client/src/pages/home.tsx` | The single page: header, password checker (with the HIBP toggle), generator panel, info cards, footer. |
| `client/src/components/strength-result.tsx` | Score meter, side-by-side classical and post-quantum cards, zxcvbn feedback, matched patterns. |
| `client/src/components/methodology.tsx` | The "How we calculate this" explainer. Its numbers come from `strength/config.ts`. |
| `client/src/components/generator-panel.tsx` | Target-entropy slider, the three generator modes, suggestion cards. |
| `client/src/components/copy-button.tsx` | Clipboard copy with a toast. |
| `client/src/components/ui/` | Vendored shadcn/ui (Radix) components, kept as upstream. |
| `client/src/lib/strength-ui.ts` | Maps ratings to colours; formats bits and rates. |
| `client/src/lib/hibp.ts` | Optional k-anonymity breach check. |
| `client/src/strength/` | Strength engine: pure TypeScript, no React. |
| `client/src/generator/` | Generators: pure TypeScript, no React. |
| `client/public/_headers` | Response headers for Netlify / Cloudflare Pages. |
| `security-headers.ts` | Single source of truth for the CSP. |
| `vite.config.ts` | Dev/preview server (`PORT`, `HOST`), build to `dist/`, CSP meta injection. |
| `wrangler.jsonc` | Cloudflare Workers deployment: serves `dist/` as static assets (no Worker code), with SPA fallback. |
| `nginx.conf`, `Dockerfile` | Container image: Node 24 build stage, nginx on port 8080. |
| `.github/workflows/ci.yml` | Lint, typecheck, test, build, bundle scan, Docker header check. |

## Strength engine (`client/src/strength/`)

`analyze(password, userInputs?)` → `StrengthResult`.

1. **`estimate.ts`** loads zxcvbn-ts the first time it's needed. The core and the `language-common` and
   `language-en` dictionaries are dynamic imports, so Vite splits them into separate chunks (about 1.6 MB) and the
   main bundle stays small. The input field also starts this load as soon as it gets focus. zxcvbn runs with
   Levenshtein matching on, which catches near-misses of dictionary words.
2. zxcvbn returns `guesses`, `score` (0–4), the matched `sequence` and `feedback`. The engine adds:
   - `bits = log₂(guesses)`: effective entropy.
   - `naiveUpperBoundBits = length × log₂(pool)`, where the pool is built from the character classes present.
     It is labelled as an upper bound, never as the strength.
3. **`crackTime.ts`**: `seconds = guesses / rate` for each scenario in `ATTACKER_SCENARIOS`. A scenario with a rate
   range (the fast-hash GPU cluster) gives a min–max time.
4. **`quantum.ts`**: Grover iterations = (π/4)·√guesses, and `postQuantumBits = bits / 2`.
   - The time range = iterations ÷ (hypothetical oracle rate) ÷ √M machines.
   - `classicalIsFaster` is set when a GPU cluster would finish first.
   - `shorNote` explains that Shor does not apply to passwords. There is deliberately no Shor time field, and a
     test enforces that. The UI shows this note in the "How we calculate this" explainer, not on the
     post-quantum card.
5. **`rating.ts`**: the classical rating comes from the zxcvbn score. The quantum-resistance rating comes from
   `bits` and the thresholds in config.

**`config.ts`** holds every assumption, each with its source in a comment. To change an attacker rate, the quantum
oracle rate, the machine count, a rating threshold or the default target, edit this file and nowhere else. The
explainer and README tables read from it or describe it.

## Generators (`client/src/generator/`)

| File | Responsibility |
| --- | --- |
| `rng.ts` | `randomInt(n)`: `crypto.getRandomValues` (32-bit) with rejection sampling. Values at or above the largest multiple of n are redrawn, so there is no modulo bias. The source is injectable for tests. |
| `charset.ts` | Random-character passwords. Length = ⌈target ÷ log₂ \|charset\|⌉. Options: drop symbols, drop look-alikes. There's no "one of each class" rule, because it would reduce entropy. |
| `passphrase.ts` | EFF large wordlist (7,776 words, ≈12.925 bits each). Only random options earn extra bits: random capitalisation +1 bit per word, a random digit +log₂10. "Every Word" capitalisation and the separator add 0. |
| `strengthen.ts` | Appends CSPRNG-chosen EFF words or characters to the user's input. Credited bits = min(zxcvbn(variant), zxcvbn(original) + added bits). A variant is returned only if it reaches the target. |
| `eff_large_wordlist.txt` | Bundled words (raw import). License and checksum are in `WORDLIST_LICENSE.md`. |

**Which entropy is shown.** For generated secrets the UI shows the *exact* entropy of the process, because it is
known, with zxcvbn's estimate next to it. zxcvbn can't tell a string is random: it rates a random 20-character,
131-bit password at about 66 bits, and a 10-word EFF passphrase at 190–200 bits. For passwords the user types, only
zxcvbn's estimate is used.

## UI flow

- **Checker:** the user types a password, then presses **Check** or Enter. `analyze()` runs, plus `checkPwned()` if
  the user switched it on.
  - Editing the field clears any earlier result, and a request counter throws away results that arrive late.
  - The field sets `autocomplete="off"`, `spellcheck=false` and the password-manager ignore attributes. It is not
    inside a `<form>`, so it can never be submitted into a URL.
- **Generator:** the user picks a target (40–256 bits, default 128) and a mode, then presses **Generate**. Each
  suggestion is scored with `analyze()` so its classical rating can be shown; its post-quantum rating comes from
  the generator's bits.
- **"Strengthen mine"** uses the password currently in the checker field. It stays in memory; nothing is sent
  anywhere.

## Security model

| Concern | Control |
| --- | --- |
| Password leaves the device | No backend. CSP `connect-src 'self' https://api.pwnedpasswords.com`. The only outbound call is the opt-in HIBP range query (5-char hash prefix, `Add-Padding`, no credentials, no referrer). |
| Third-party scripts or injection | CSP `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`. Fonts are self-hosted and the build inlines no assets, so `font-src 'self'` holds. `style-src` allows `'unsafe-inline'` because Radix and framer-motion set style attributes. |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options: DENY` (headers only). |
| Caching and referrers | `Cache-Control: no-store` on HTML (hashed assets are immutable). `Referrer-Policy: no-referrer`. nginx logs neither query strings nor referrers. |
| Weak randomness | Only `crypto.getRandomValues`. ESLint makes `Math.random` and `console` errors in `strength/`, `generator/` and `hibp.ts`. Tests spy on `Math.random`. |
| Header drift | `security-headers.ts` is the source; `security-headers.test.ts` fails if `_headers` or `nginx.conf` differ. |

Where headers come from: Cloudflare (Workers static assets or Pages) and Netlify use `dist/_headers`, Docker uses
`nginx.conf`, and any static host gets the CSP `<meta>` tag, though a `<meta>` tag can't carry `frame-ancestors`
or cache headers. Cloudflare reads `_headers` and does not serve it as a file.

## Testing

`npm test` runs Vitest (Node environment, real zxcvbn dictionaries):

- `strength/strength.test.ts` covers:
  - known weak passwords (`password`, `P@ssw0rd!`, `qwerty123`, dates, repeats) score ≤ 1;
  - a random 128-bit password scores 4;
  - log₂ consistency, the crack-time maths and the rating thresholds;
  - Grover halving the bits and the √M scaling;
  - the Shor note, and that no network call happens during analysis.
- `generator/generator.test.ts` covers:
  - rejection sampling, using a replayed mock source, an exact-uniformity test, and a chi-square test on the real CSPRNG;
  - CSPRNG-only use (Math.random spy, an injected source);
  - target entropy for both generators across targets, options and wordlist integrity;
  - strengthen variants reaching the target.
- `lib/hibp.test.ts` checks that only the 5-character prefix is sent, the padding handling and the error handling,
  all with a mocked `fetch`.
- `security-headers.test.ts` checks that the CSP is the same everywhere and that `connect-src` is restricted.

CI also checks the built bundle for Replit and Google Fonts references, and confirms that the running container
sends the CSP and `no-store` headers.

## Build and runtime

- Node ≥ 22.12 (`.nvmrc`: 24). Vite 7, React 18, Tailwind 3, TypeScript 5.6, ESLint 10, Vitest 5.
- `npm run dev` / `npm run preview` bind to `HOST`:`PORT` (default `localhost:3000`, `strictPort`).
- `npm run build` = `tsc --noEmit && vite build`. It writes `dist/` with `assetsInlineLimit: 0`.
- `VITE_ENABLE_HIBP=false` at build time removes the breach-check toggle completely. By default the toggle is
  shown but always starts off.

## Known limitations and possible next steps

- zxcvbn is a model of attackers. It under-rates truly random strings that users type in, and attacker rates and
  quantum assumptions are order-of-magnitude guesses (see the README methodology section).
- zxcvbn runs on the main thread. If typing ever feels slow on low-end devices, move it into a Web Worker.
- Unused vendored shadcn components and their dependencies (e.g. recharts, carousel) could be pruned. Tree-shaking
  already keeps them out of the bundle.
- Serving from a sub-path (e.g. GitHub Pages project sites) needs Vite's `base` option.

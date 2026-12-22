# Passwordr

**Check your password. Quantum-proof it.**

A password strength checker and generator that runs entirely in your browser.

- **Checks** a password with [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn), which models how real attackers
  guess: leaked-password lists, English words, names, keyboard walks, l33t substitutions, dates, repeats and
  sequences.
- **Estimates crack times** for four documented classical attacker scenarios. It also shows an honest
  **post-quantum** (Grover) estimate side by side, and explains why Shor's algorithm is irrelevant to passwords.
- **Generates** random-character passwords and EFF-wordlist passphrases from `crypto.getRandomValues`, sized to a
  target entropy (128 bits by default). It can also offer stronger variants of your own password, with the
  honest caveat that a fresh random password is better.
- **Privacy:** nothing you type is sent over the network, logged, stored, or put in a URL. An optional
  [Have I Been Pwned](https://haveibeenpwned.com/Passwords) breach check is off by default; when turned on it sends
  only the first 5 characters of the password's SHA-1 hash (k-anonymity).

The project began as a Replit prototype with an Express/Postgres/OpenAI backend. It is now a static site with no
server.

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How the app is built: modules, data flow, security model, testing, build and runtime |
| [`design_guidelines.md`](design_guidelines.md) | UI structure, components, colours and interaction rules |
| [`docs/INSPECTION.md`](docs/INSPECTION.md) | The original prototype, why it was rebuilt, the plan, and how the result differs from that plan |
| [`client/src/generator/WORDLIST_LICENSE.md`](client/src/generator/WORDLIST_LICENSE.md) | Source, checksum and license of the EFF wordlist |

## Run it locally

Requires Node.js ≥ 22.12 (`.nvmrc` pins 24 LTS).

```sh
nvm use            # optional
npm ci
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint (also forbids `Math.random` in security code) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run preview` / `npm start` | Serve `dist/` locally |

Configuration (copy `.env.example` to `.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port for `dev` / `preview` |
| `HOST` | `localhost` | Interface to bind; use `0.0.0.0` to expose it on your network |
| `VITE_ENABLE_HIBP` | `true` | Build-time. `false` removes the optional breach check from the build; otherwise the toggle is shown but always starts off |

## Deploy

`npm run build` produces a fully static `dist/` folder. Put it on any static host. In every option except Docker,
the security headers (CSP, `no-store` on HTML, `no-referrer`, frame denial) come from `client/public/_headers`,
which the build copies to `dist/_headers`.

- **Cloudflare (Workers with static assets), the recommended option.** `wrangler.jsonc` serves `dist/` with no
  server code and falls back to `index.html` for unknown paths. In the dashboard go to **Workers & Pages → Create
  application → From Git Repository**, pick this repo, and set:

  | Setting | Value |
  | --- | --- |
  | Project name | `passwordr` (must match `name` in `wrangler.jsonc`) |
  | Production branch | `main` |
  | Build command | `npm run build` |
  | Deploy command | `npx wrangler deploy` (the default) |
  | Non-production branch deploy command | leave the default |
  | Root directory | leave blank |

  Node comes from `.nvmrc` (24). If a build uses the wrong version, add a build variable `NODE_VERSION` = `24`
  under the Worker's **Settings → Build**. Each push to `main` redeploys to `passwordr.<your-subdomain>.workers.dev`.
  Add a custom domain under **Settings → Domains & Routes**.

  From your own machine you can instead run `npx wrangler login` once, then `npm run deploy`.
  `npm run preview:cf` serves the build locally in Cloudflare's runtime, with the real headers.
- **Netlify / Cloudflare Pages:** build command `npm run build`, output directory `dist`.
- **GitHub Pages / S3 / anything else:** upload `dist/`. The CSP is also embedded as a `<meta>` tag, but hosts that
  can't set headers lose `frame-ancestors` and the cache headers. To serve from a sub-path, set Vite's
  [`base`](https://vite.dev/config/shared-options.html#base).
- **Docker** (nginx, port 8080, headers from `nginx.conf`):

  ```sh
  docker build -t passwordr .
  docker run --rm -p 8080:8080 passwordr   # http://localhost:8080
  ```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and build, then builds the Docker image and checks
the response headers.

## Project layout

```
docs/                      ARCHITECTURE.md, INSPECTION.md
client/
  index.html
  public/_headers          security headers for Cloudflare and Netlify
  src/
    strength/              pure TS strength engine (no React)
      config.ts            every attacker rate, quantum assumption and threshold, with sources
      estimate.ts          zxcvbn wrapper → StrengthResult (lazy-loads dictionaries)
      crackTime.ts         classical scenarios
      quantum.ts           Grover model + Shor note
      rating.ts            classical and quantum-resistance ratings
    generator/             CSPRNG (rejection sampling), random chars, EFF passphrases, strengthen
    lib/hibp.ts            optional k-anonymity breach check
    components/, pages/    React UI (shadcn/ui + Tailwind)
security-headers.ts        single source for the Content-Security-Policy (+ a test that keeps copies in sync)
wrangler.jsonc             Cloudflare Workers deployment (static assets)
nginx.conf, Dockerfile     container deployment
eslint.config.js           lint rules (Math.random / console banned in security code)
.github/workflows/ci.yml   lint, typecheck, test, build, Docker header check
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for what each module does.

## Methodology

### Effective entropy

zxcvbn estimates **guesses**: how many attempts an attacker with good wordlists and rules needs to reach your
password. We report **effective entropy = log₂(guesses)**. The familiar `length × log₂(charset)` figure is shown
separately as a **naive upper bound**. It is only true if every character was chosen at random, which a
human-picked password never is. (`P@ssw0rd!` has a 59-bit upper bound but about 5 bits of effective entropy.)

For **generated** secrets we know the process, so we report its exact entropy (e.g. 20 chars × log₂ 94 =
131 bits; 10 EFF words × log₂ 7776 = 129 bits). zxcvbn's estimate is shown next to it. zxcvbn can't tell that a
string is random and under-rates random characters (about 66 bits for that 131-bit password). It can also
over-rate a passphrase, because it doesn't know the words were drawn from a 7,776-word list.

### Classical attackers

Time = guesses ÷ rate. All rates are in `client/src/strength/config.ts`:

| Scenario | Rate | Basis |
| --- | --- | --- |
| Online, throttled | 10 / hour | NIST SP 800-63B rate limiting (zxcvbn uses 100/h) |
| Online, unthrottled | 10 / s | network-bound guessing |
| Offline, slow hash (bcrypt / scrypt / Argon2) | 10⁴ / s | hashcat bcrypt benchmarks, OWASP cost settings |
| Offline, fast hash (MD5 / SHA-1 / NTLM) | 10¹¹–10¹² / s | one to ~10 current GPUs (hashcat) |

These are order-of-magnitude assumptions. Real attacks depend on the hash, its cost settings and the attacker's
budget.

### Quantum attackers

- **Grover's algorithm** searches N candidates in about (π/4)·√N oracle calls. A password worth *b* bits
  classically is therefore worth about **b/2 bits** against a quantum attacker ("post-quantum effective bits").
- The time shown is a **range** for a **hypothetical** fault-tolerant machine performing 10³–10⁶ Grover iterations
  per second. No such machine exists. Each iteration has to evaluate the entire hash function reversibly inside an
  error-corrected circuit, so it is many orders of magnitude slower than a GPU guess. For slow hashes like bcrypt
  or Argon2 the real figure would be far lower still.
- Grover iterations are **sequential**. Splitting the search over M machines only cuts the time by **√M**
  (Zalka 1999), not M. For weak passwords an ordinary GPU cluster is simply faster, and the UI says so.
- **Shor's algorithm** breaks public-key cryptography (RSA, elliptic curves). It does **not** attack password hashes
  or symmetric secrets, so it does not weaken passwords at all. We deliberately show no Shor crack time.

### Ratings

| Effective bits | Rating |
| --- | --- |
| < 64 | Weak even classically |
| 64 – 100 | Classically OK, marginal post-quantum |
| 100 – 128 | Strong |
| ≥ 128 | Quantum-resistant (≥ 64 bits remain after Grover) |

The classical badge uses zxcvbn's 0–4 score.

### Limitations

- These are **estimates**, not guarantees. zxcvbn is a good model of attackers, not a perfect one, and the attacker
  rates and quantum assumptions are adjustable guesses.
- A password that has been **leaked, reused or phished** is weak whatever it scores. Turn on the breach check to
  catch known leaks.
- Quantum figures are speculative by nature. They are there to show *scale* (halved bits, √M parallelism), not to
  predict a date.

## Testing

`npm test` runs 62 Vitest tests against the real zxcvbn dictionaries. They cover:

- **Weak passwords:** known weak ones score low (`password`, `P@ssw0rd!`, `qwerty123`, dates, repeats).
- **Random passwords:** a random 128-bit password scores 4.
- **Quantum model:** Grover halves the bits, √M parallelism works, and the Shor note is present with no Shor time.
- **Generators:** they reach their target entropy and use only the CSPRNG. Rejection sampling is checked with a
  mocked source and a chi-square test.
- **Breach check:** only a 5-character prefix is sent (mocked `fetch`).
- **Security headers:** the CSP is the same in every place it's defined.

CI also builds the Docker image and checks its security headers.

## Privacy and security

- All checking and generation happen client-side. There is no backend, no analytics and no logging. The password
  field disables autocomplete, spellcheck and password-manager capture, and it is not inside a `<form>`, so it can
  never be submitted into a URL. Checking runs when you press **Check** or Enter, not as you type.
- All randomness comes from `crypto.getRandomValues`, with rejection sampling to avoid modulo bias. ESLint fails the
  build if `Math.random` appears in the strength, generator or HIBP code.
- CSP: `default-src 'self'`, no third-party scripts, and `connect-src` limited to the site itself plus
  `api.pwnedpasswords.com` (used only if you turn on the breach check). Fonts and all other assets are served as
  same-origin files: nothing is inlined, nothing is loaded from a CDN.
- Security headers come from `client/public/_headers` (Cloudflare, Netlify) or `nginx.conf` (Docker):
  CSP, `no-store` on HTML, `no-referrer`, `nosniff`, frame denial and a Permissions-Policy.

## Credits and licenses

- Code: MIT.
- [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn): MIT.
- [EFF Large Wordlist](https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases): CC BY 3.0 US. See
  [`client/src/generator/WORDLIST_LICENSE.md`](client/src/generator/WORDLIST_LICENSE.md).
- Inter and JetBrains Mono fonts: SIL Open Font License 1.1, via Fontsource.

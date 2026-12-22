# Passwordr Design Guidelines

These guidelines describe the UI as currently built. Code lives in `client/src/pages/home.tsx` and
`client/src/components/`. For the system architecture, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Design approach

A utility-focused security tool built on shadcn/ui (Radix primitives) and Tailwind, inspired by 1Password,
Bitwarden and Linear. The UI should build trust through clarity and restraint, and above all through **honesty**:
never show more precision or certainty than the estimates have.

## Core principles

1. **Clarity first.** Every element helps communicate how guessable a password is.
2. **Progressive disclosure.** Headline ratings first; patterns, crack-time tables and methodology on demand.
3. **Honest numbers.** Show ranges where the inputs are uncertain. Label hypothetical figures (quantum) as
   hypothetical. Label the naive charset^length figure as an upper bound. Never invent a Shor crack time.
4. **Visible privacy.** Make it obvious that nothing leaves the browser, and make the one optional network
   feature (the breach check) opt-in and explained in place.
5. **Responsive.** Mobile-first, with single-column stacking; the two rating cards sit side by side from `md` up.

---

## Typography

- **Fonts:** Inter Variable (UI) and JetBrains Mono Variable (passwords, tokens), self-hosted through Fontsource.
  No external font requests, which the CSP's `font-src 'self'` requires.
- **Hierarchy:**
  - App title: `text-xl md:text-2xl font-bold tracking-tight`
  - Card titles: `text-xl md:text-2xl font-semibold`
  - Rating figures (bits): `text-3xl font-bold tabular-nums`, coloured by rating
  - Card section headings: `text-sm font-semibold` with a leading icon
  - Body and explainer: `text-sm`; helper text and table detail: `text-xs text-muted-foreground`
  - Passwords and matched tokens: `font-mono`, `break-all`

## Layout

- Page container: `max-w-3xl`, centred, `px-4`, with cards stacked using `space-y-8`.
- Main cards: `p-6 md:p-8 shadow-lg`.
- Rating cards: `grid gap-4 md:grid-cols-2` (Classical | Post-quantum).
- Info cards below the tools: `max-w-4xl`, `md:grid-cols-3`.
- Spacing scale: Tailwind 2 / 3 / 4 / 6 / 8 / 12.

---

## Page structure

1. **Header** (`border-b`): lock icon, "Passwordr", tagline "Check your password. Quantum-proof it.", and
   a theme toggle.
2. **Password Strength Meter** card:
   - A "Stays in your browser" badge.
   - Password input (`h-11`, monospace) with a show/hide button inside the field on the right.
   - Breach-check toggle, only when the build enables it. It is **off by default**, and its label explains that
     only 5 characters of the SHA-1 hash are sent.
   - Full-width **Check password strength** button; Enter also checks.
   - The breach result, when the toggle was on.
   - **Strength result:** score meter, the two rating cards, feedback, "Password strength estimator analysis",
     "How we calculate this".
3. **Generate a strong password** card:
   - Target-entropy slider (40–256 bits, step 4, default 128; shows "quantum-resistant" at 128 or more).
   - Tabs: **Characters** / **Passphrase** / **Strengthen mine**, each with its options and a live "N characters
     / N words needed" line.
   - **Generate** button, which turns into **Generate again**, then the suggestion cards.
4. **Info cards:** How it works, Privacy, Best practice.
5. **Footer:** privacy statement and credits (zxcvbn-ts, MIT; EFF large wordlist, CC BY 3.0 US, with links).

---

## Components

### Score meter
Five equal segments (`h-2 rounded-full`), filled up to the zxcvbn score (0–4) in that score's colour. It has
`role="meter"` with `aria-valuenow`.

### Classical card
- A rating badge (Very weak → Very strong, from the zxcvbn score).
- **Effective bits** as the large figure, then the zxcvbn score and naive upper bound as small text.
- A compact table with one row per attacker scenario: name, rate, and time (shown as a range when the rate is a
  range).

### Post-quantum card
- A rating badge (Weak even classically / Classically OK, marginal post-quantum / Strong / Quantum-resistant).
- **Post-quantum bits** (bits ÷ 2) as the large figure, captioned "Effective bits per Grover's Algorithm
  (hypothetical)".
- "Grover, hypothetical machine": the time **range**, the iteration count and the assumed rates. The heading
  already says the machine is hypothetical, so the card doesn't repeat it.
- When it applies, a note that a classical GPU cluster would be faster.
- The card doesn't mention Shor. "How we calculate this" explains why Shor's algorithm doesn't affect passwords.

### Feedback and patterns
- zxcvbn's warning (warning icon, `text-strength-weak`) and suggestions (lightbulb icon), in a `bg-muted/30` panel.
- "Password strength estimator analysis": each zxcvbn match shows its token as `code`, a description such as `seasons word "summer"
  (rank 2)`, and 10^x guesses. Brute-force segments are hidden unless they're the only match.

### "How we calculate this"
A collapsible `prose prose-sm` explainer. Every number in it comes from `strength/config.ts`, so it can't drift
from the engine.

### Suggestion card
- Monospace value with a copy button.
- Three badges: entropy (with the breakdown as a tooltip), classical rating, and post-quantum bits plus rating.
- A one-line breakdown, e.g. "20 characters × log2(94) … zxcvbn estimate: 66 bits".
- In **Strengthen mine**, the honest-advice paragraph above the button stays visible at all times.

### Buttons and controls
- Primary actions: full-width `size="lg"` with a leading icon (spinner while busy).
- Icon-only buttons: `size="icon"`. Positioned icon buttons go **inside a positioned wrapper**, because the theme's
  `hover-elevate` utility forces `position: relative` on buttons.
- Options: `Switch` and `Select` from shadcn/ui.

## Colour

The strength tokens `strength-very-weak`, `-weak`, `-moderate`, `-strong` and `-very-strong` (text, bg and
`/30` borders) are used through `lib/strength-ui.ts`:

| Classical (zxcvbn score) | Token | Quantum rating | Token |
| --- | --- | --- | --- |
| Very weak (0) | very-weak | Weak even classically | very-weak |
| Weak (1) | weak | Classically OK, marginal PQ | moderate |
| Fair (2) | moderate | Strong | strong |
| Strong (3) | strong | Quantum-resistant | very-strong |
| Very strong (4) | very-strong | | |

Each tone also has an icon (ShieldX, ShieldAlert, Shield, ShieldCheck, ShieldPlus) shown in the rating badge, so
a rating never relies on colour alone. Rating badges wrap inside their card; they are never truncated.

All colours are CSS variables in `client/src/index.css` (`:root` for light, `.dark` for dark); components use
only the Tailwind token names, never hex values. The initial theme follows `prefers-color-scheme`, and the header
toggle overrides it.

- **Light (white + cobalt):** white background, very light cobalt cards (#F4F9FD), dark-cobalt text (#0B1D2E).
  Primary is cobalt #006FB9 (buttons, links, focus rings). `highlight` (#0096C7) is used only for borders, icons,
  hover and large text, because it is 3.4:1 on white.
- **Dark (black + grey + terminal green):** #0A0A0A background, #1A1A1A / #2A2A2A surfaces, grey borders and
  muted text. Primary is terminal green #4AF626, with black text on green. Bit counts use the monospace font.
  The strength scale avoids lime: strong is teal, very strong is sky blue.

## Interaction

- Checking is **button-triggered** (or Enter); there is no as-you-type analysis. Editing the field clears the
  previous result so a stale rating is never shown next to new text.
- Focusing the password field preloads the zxcvbn dictionaries.
- Animations are restrained: a short fade/slide when results appear (framer-motion).
- Copy shows a toast: "Copied to clipboard. Paste it into your password manager."

## Accessibility

- Every icon-only control has an `aria-label` (show/hide, copy, theme).
- Labels are linked to inputs (`htmlFor`), and the meter has ARIA values.
- Keyboard: Tab through the controls, Enter to check; the Radix tabs, selects and switches are keyboard-accessible.
- Touch targets are at least 40 px. Text contrast meets WCAG AA in both themes.

## Icons

lucide-react, size `h-4 w-4` inline (`h-5 w-5` in info cards). Key icons:

| Icon | Meaning |
| --- | --- |
| `Lock` | brand |
| `Shield` / `ShieldAlert` / `ShieldCheck` | privacy and breach status |
| `Cpu` | classical |
| `Atom` | post-quantum |
| `Dices` / `Key` / `Wand2` | generator modes |
| `ListTree` | patterns |
| `Info` | explainer |

## Privacy and trust signals

- The "Stays in your browser" badge next to the input.
- The breach-check toggle is off by default, with its k-anonymity explanation right in the label.
- The footer states that nothing is sent, logged or stored, and credits third-party data and licenses.
- No analytics, no tracking, no external fonts or scripts.

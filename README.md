# Kwara AI

React + TypeScript + Vite + Tailwind CSS v4 frontend, themed from the **Ayomikun Ayobami Brand** doc.

```bash
npm install
npm run dev        # http://localhost:5173, design-system showcase
npm run typecheck
npm run build
```

## Design system

All tokens live in [`src/styles/tokens.css`](src/styles/tokens.css) (Tailwind v4 `@theme`).
Default Tailwind colours, radii and shadows are **reset**, so only brand tokens exist
("Don't introduce colours outside the tokens").

| Area | Tokens / classes |
| --- | --- |
| Colour | `lime #D8FF00`, `navy #102C40`, `paper #F7FAFC`, `white`, `mist #EEF2F5`, `line #DDE3E8`, `slate #5A6E7C`, `navy-deep #0A1C29`, `navy-soft #1E4A69`, `grid-line` (navy 10%) |
| Poster type (Poppins) | `type-headline` 88/900, `type-headline-landscape` 74/900, `type-band` 42/800, `type-byline` 30/800, `type-bubble-title` 30, `type-bubble-body` 21 |
| Interface type (Urbanist) | `type-stat` 64/500, `type-greeting` 26, `type-card-title` 19, `type-body` 15, `type-caption` 13 |
| Spacing | default 4px scale (`p-2` = 8, `p-4` = 16, `p-6` = 24) + `edge` 56px, `grid` 60px |
| Radius | `rounded-sm` 16, `rounded-card` 26, `rounded-sticker` 40, `rounded-pill` 999 |
| Shadow | `shadow-sticker` (0 18 40 navy 35%), `shadow-bubble` (0 10 24 navy 28%) |
| Ground | `bg-ground`: lime with 60px navy-10% grid |

### Contrast rules (enforced in components)

- On **lime**: text is always **navy**. Never paper, white or slate.
- On **navy**: text is **paper** or **lime**.
- **slate** is for captions on white or mist only.

### Components

- `src/components/ui`: `Button`, `Card`, `Stat`, `PillTabs`, `Input` (UI-cutout pattern: mist ground, white cards, lime hero card, pill tabs)
- `src/components/brand`: `Sticker` (14px white border, always rotated), `Band` (navy, -1.5°), `SpeechBubble`, hand-drawn strokes (`Underline`, `CurlyArrow`, `Burst`, `Crosshatch`)

Import with the `@/` alias, e.g. `import { Button } from "@/components/ui"`.

### Rules from the brand doc worth remembering

No gradients, no emoji, no new colours. One band and one bubble per post. Keep 56px (`edge`) clear around frame edges.
Hand-drawn strokes are for arrows, underlines and bursts only, never icons. Icons inside cutouts are 2px navy line icons.

### Notes

- Fonts are self-hosted via `@fontsource/poppins` and `@fontsource-variable/urbanist`. No font files were uploaded in the brand doc, so these are the Google Fonts families it names.
- The brand doc lists no components or assets yet (no logo, by design: "No logo, no tagline").

# Mekina360 design system (Master)

The single source of truth for how Mekina360 looks. Built with the UI UX Pro Max skill
(`--design-system` for "car marketplace" and "automotive car dealership", plus colour, typography and UX searches),
then adjusted for the product. Pages may add overrides in `pages/<page>.md`; otherwise these rules apply everywhere.

## Pattern
- **Marketplace / directory**: search is the main call to action. Hero search on the website, search bar first in the app.
- Page order on the website home: hero search, tools (valuation, price guide, calculators, sell), filters + results, footer.
- Trust cues on every buying surface: "Reviewed listings", "Verified sellers", typical-price and mileage checks.
- Filters stay visible (left panel on computers, filter button + chips on phones). Never hide filters.

## Style
- **Flat design**: solid colours, 1px hairline borders instead of shadows, no gradients.
  Shadows only on things that float (pop-up windows, photo arrows).
- Corners: 12px for cards and panels, 8px for buttons, inputs and chips (softer than strict flat, friendlier for a consumer marketplace).
- Hover: colour/border change in 150 ms; nothing jumps or scales. All motion turns off with "reduce motion".

## Colour
| Role | Light | Dark | Use |
|---|---|---|---|
| Brand slate | `#1E293B` | `#E2E8F0` | Header logo tile, hero, selected chips, icons in tool cards |
| Action red | `#DC2626` (hover `#B91C1C`) | `#F87171` with dark text | Main buttons, prices' call to action, active tab. Red is for actions only |
| Background | `#F8FAFC` | `#0B1120` | Page |
| Surface | `#FFFFFF` / `#F1F5F9` | `#111A2E` / `#1E293B` | Cards, panels |
| Text | `#0F172A` | `#F1F5F9` | |
| Muted text | `#475569` | `#94A3B8` | Secondary text (7:1 and 6.8:1) |
| Border | `#E2E8F0` | `#263247` | |
| Success / warning / info / error | `#15803D` / `#92400E` / `#1D4ED8` / `#B91C1C` on tinted backgrounds | lighter versions | Always with an icon or word, never colour alone |

All text pairs meet 4.5:1 (checked when this system was made). Focus rings are a 3px blue outline (`--info`) so they never look like an error.

## Typography
- **Outfit** (500, 700, 800) for headings, prices and the wordmark. **Rubik** (400, 500, 600) for everything else.
- Self-hosted in `public/fonts` (SIL Open Font License), so nothing loads from Google.
- Body 15.5px / 1.5. Nothing under 12px. Headings use `text-wrap: balance`.

## Logo
- The mark is an **"M" inside a full-turn (360°) arrow**: a red ring with an arrowhead around a white "M", on a slate tile. It stands for the whole car journey: buy, sell and rent.
- Wordmark: "Mekina" in slate (white on dark) + "360" in red, Outfit 800, written as one word: **Mekina360**.
- Files: `public/icon.svg` (master), `src/ui.jsx` `BrandMark` (tile, or mark-only with `tile={false}`), app icons via `brand/make-app-icons.sh`,
  graphics and the photo watermark via `brand/make-graphics.py`, channel post images in `src/admin/postTemplates.js`.

## Icons
- Line icons (1.8px stroke) from the app's icon set. No emoji as interface icons (emoji stay in Telegram messages only).
- Icon-only buttons always have an accessible name.

## Pre-delivery checklist
- [ ] No emoji as icons; one icon style per level
- [ ] Every clickable thing has a pointer cursor and a visible focus ring
- [ ] Hover changes colour only (150-200 ms); reduced motion respected
- [ ] Text contrast 4.5:1 in light and dark
- [ ] Touch targets at least 44px on phones
- [ ] Checked at 375, 768, 1024 and 1440px wide

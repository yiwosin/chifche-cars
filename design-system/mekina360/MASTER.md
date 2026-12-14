# Mekina360 design system (Master)

The single source of truth for how Mekina360 looks. Based on a car-classifieds mobile UI kit the owner chose
(clean white screens, deep navy, bright blue, rounded cards), checked against the UI UX Pro Max skill's rules.
Everything is drawn for Mekina360; nothing is copied from the kit. Pages may add overrides in `pages/<page>.md`.

## Pattern
- **Classifieds marketplace, search first.** Phone home: navy search card ("Find your perfect car": search, price, city),
  then Browse by make, categories, and car cards. Website home: the same search in a navy hero, tools, filter sidebar, results.
- **Bottom bar**: Buy, Rent, a raised blue **Sell** button in the middle, Saved, Me.
- Car page: big photo with a photo count, title, price, place; **navy + blue button pair** (offer or message owner on navy, the main action on blue);
  key details as icon tiles (Year, Mileage, Fuel, Gearbox), then the full details.
- Trust cues: Featured (yellow), Verified (green), Broker (blue) badges; "Reviewed listings" on the website.

## Style
- Light and airy: cool white background, white cards with a 1px border and a soft shadow (none in dark mode).
- Corners: 18px cards, 12–14px buttons and inputs, pills (fully round) for chips, badges and small tags; 22–28px for the navy search card and hero.
- Hover and press: colour, border or shadow changes in 150 ms; all motion off with "reduce motion".

## Colour
| Role | Light | Dark | Use |
|---|---|---|---|
| Navy | `#0E1525` | `#F1F5FB` (as text) | Search card, hero, selected chips, second buttons, logo tile |
| Blue | `#2563EB` (hover `#1D4ED8`) | `#60A5FA` with dark text | Main buttons, links, active tab, the Sell button, prices' highlights |
| Light blue | `#7FB0FF` | | Accent words on navy ("perfect car") |
| Background / surfaces | `#F4F6FB` / `#FFFFFF` / `#EEF2F8` | `#0A0F1C` / `#121A2B` / `#1A2438` | |
| Text / muted / border | `#0E1525` / `#586379` / `#E4E9F2` | `#F1F5FB` / `#9AA6BC` / `#223049` | |
| Featured | `#FDE68A` with `#422006` text | | Yellow pill with a star |
| Saved heart | `#F97316` | `#FB923C` | |

All text pairs meet 4.5:1. Focus rings are a 3px blue outline.

## Typography
- **Plus Jakarta Sans** for everything (400, 500, 600, 700, 800). Self-hosted in `public/fonts` (SIL Open Font License).
- Headings 800 with tight letter-spacing; two-tone headings with one word in blue ("Find your **perfect car**").
- Body 15.5px / 1.5. Nothing under 11.5px (small tags only).

## Logo
- An **"M" inside a full-turn (360°) arrow**: blue ring and arrowhead around a white "M", on a navy tile.
- Wordmark: "Mekina" in navy (white on dark) + "360" in blue, 800 weight.
- Files: `public/icon.svg` (master), `src/ui.jsx` `BrandMark`, `brand/make-app-icons.sh`, `brand/make-graphics.py`, `src/admin/postTemplates.js`.

## Icons
- Line icons from the app's icon set; no emoji as interface icons. Make tiles show the make's initial, not company logos.
- Icon-only buttons always have an accessible name.

## Pre-delivery checklist
- [ ] No emoji as icons; no brand logos we don't own
- [ ] Pointer cursor and visible focus on everything clickable
- [ ] Text contrast 4.5:1 in light and dark
- [ ] Touch targets at least 44px on phones
- [ ] Checked at 375, 768, 1024 and 1440px wide, light and dark

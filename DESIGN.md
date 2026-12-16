# DESIGN.md — Noche Viva · Havana Residences

## Design System Direction

Reading this as: a nocturnal boutique-hotel showcase and staff operations portal for Old Havana travelers and front-desk staff, with a warm lantern-lit, deep-obsidian and rum-amber editorial language, leaning toward Noche Viva hospitality craft.

- **Brand World**: **Noche Viva** (Old Havana & Malecón Quarter, Cuba) — restored 18th-century colonial residences and twilight rooftop suites framed by warm streetlamp amber, weathered coral-terracotta plaster, mahogany louvers, and deep nocturnal obsidian skies.
- **Core Palette Tokens**:
  - **Guest Front Page & Nocturnal Showcase (`index.html` / `styles.css`)**:
    - `--canvas`: `#0e090b` (Smoked Havana Obsidian)
    - `--surface`: `#191114` (Velvet Cacao Card Surface)
    - `--surface-raised`: `#23171b` (Warm Mahogany Elevation)
    - `--paper`: `#faf0e4` (Candlelight Parchment)
    - `--accent`: `#d95c2b` (Burnt Havana Coral / Streetlamp Amber)
    - `--gold`: `#e0a958` (Aged Rum Brass)
    - `--stay-green` (Primary Action Ink / Accent): `#6b1d24` (Havana Oxblood Burgundy)
    - `--stay-paper` (Booking Dialog Surface): `#faf2e9` (Warm Limestone Paper)
    - `--stay-ink`: `#261417` (Espresso Mahogany Ink)
  - **Admin Operations Portal & Staff Sign-In (`admin.html` / `login.html` / `admin.css`)**:
    - Sidebar Rail: Deep Havana Velvet Burgundy (`#1e0e13` canvas, `#2b151c` surface, `#e3a857` aged gold active state, `#fdf3e7` ink)
    - Workspace Surface: Warm Limestone Desk (`#f3ebe2` canvas, `#fffbf6` surface, `#261518` ink, `#6b1d24` primary button, `#a85527` amber hover/highlight)
- **Typography**:
  - Editorial Display (`index.html`, `login.html`, `admin.html` hero/titles): `"Ogg Medium", Georgia, serif`
  - UI Sans & Body: `Inter, Satoshi, "DM Sans", system-ui, -apple-system, sans-serif`
  - Tabular Numerals & References: `"JetBrains Mono", "SFMono-Regular", Consolas, monospace` with `font-variant-numeric: tabular-nums`

---

## Target Redesign Specification

- **Visitor Mode**: `Experience` (Guest Scrollytelling Front Page) · `Operate` (Booking Dialog & Staff Portal)
- **Taste Dials**:
  - Guest Front Page: `DESIGN_VARIANCE: 6`, `MOTION_INTENSITY: 5`, `VISUAL_DENSITY: 4`
  - Booking Dialog & Admin Portal: `DESIGN_VARIANCE: 4`, `MOTION_INTENSITY: 3`, `VISUAL_DENSITY: 7`
- **Geometry & Accessibility Floor**:
  - Control radii `6px` vs outer container radii `14px–18px`
  - WCAG AA contrast across dark nocturnal surfaces and warm parchment booking/admin surfaces
  - Minimum `44×44px` interactive targets on mobile, `≥16px` inputs, and full `prefers-reduced-motion` support

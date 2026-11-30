# DESIGN.md — Mostar City Heritage Hotel System

## Current State (Extracted)

- **Brand World**: Mostar City Heritage Sanctuary (Bosnia and Herzegovina) — riverfront Ottoman & Mediterranean stone architecture overlooking Stari Most and the emerald Neretva River.
- **Core Palette Tokens**:
  - `--canvas`: `#0b1110` (Deep Obsidian)
  - `--ink`: `#111411` (Obsidian Ink)
  - `--paper`: `#fdf1e1` (Warm Heritage Parchment)
  - `--accent`: `#b89065` (Mostar Limestone / Aged Bronze)
  - `--emerald`: `#1b3b36` (Neretva River Emerald)
- **Typography**:
  - Marketing / Story Surface (`index.html`): `"Ogg Medium"` display paired with `Inter, Satoshi, system-ui, sans-serif`.
  - Admin Operations Surface (`admin.html`): UI Sans (`"Satoshi", "General Sans", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`) paired with Tabular Monospace (`"JetBrains Mono", "SFMono-Regular", Consolas, monospace`) and `font-variant-numeric: tabular-nums`.

---

## Target Redesign & Admin Operations Specification

- **Visitor Mode**: `Operate` (Admin Operations Portal)
- **Taste Dials**:
  - `DESIGN_VARIANCE`: `4` (Structured, scannable operational hierarchy with asymmetric split panels for arrivals/departures)
  - `MOTION_INTENSITY`: `4` (Fast 180ms cubic-bezier `(0.25, 1, 0.5, 1)` state transitions, tactile `scale(0.97)` active press, zero decorative motion)
  - `VISUAL_DENSITY`: `7` (High-density operational datagrids, 4-card KPI strip, and compact suite rate controls)

### Color & Surface Tokens (`admin.css`)

| Token | Value | Role |
| :--- | :--- | :--- |
| `--canvas` | `#0b1110` | Primary application background (deep obsidian) |
| `--surface` | `#111917` | Primary card and datagrid container surface |
| `--surface-raised` | `#16221f` | Sidebar, sticky topbar, drawer, and modal surface |
| `--surface-hover` | `#1c2b27` | Interactive row and control hover background |
| `--emerald` | `#1b3b36` | Heritage emerald accent fill and active nav surface |
| `--ink` | `#111411` | Dark contrast text on bronze primary buttons |
| `--paper` | `#fdf1e1` | Primary foreground text (16.4:1 contrast on `--canvas`) |
| `--muted` | `#b8afa2` | Secondary body & label text (8.2:1 contrast on `--surface`) |
| `--subtle` | `#8f8679` | Tertiary metadata & table column headers (4.9:1 contrast) |
| `--accent` | `#b89065` | Primary stone/bronze interactive accent |
| `--accent-hover` | `#cca477` | Hover state for stone/bronze interactive elements |
| `--border` | `rgba(253, 241, 225, 0.11)` | Crisp 1px structural hairline border |
| `--border-strong` | `rgba(184, 144, 101, 0.34)` | Highlighted focus/active border token |

### Geometry & Elevation Rules

- **Outer Containers / Cards / Modals**: `border-radius: 12px`, `1px solid var(--border)`, single-source elevation (no ghost shadows on static cards).
- **Interactive Controls (Buttons, Inputs, Selects, Status Tags)**: `border-radius: 6px`, `min-height: 44px`, `font-size: 1rem` (`16px` mobile floor).
- **Tabular Data**: `font-variant-numeric: tabular-nums` enforced on all currency figures, percentages, dates, reference codes, and timestamps.

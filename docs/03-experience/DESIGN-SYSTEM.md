# UI design system (proposed implementation)

The rules for the pages that exist now are in [DESIGN.md](../../DESIGN.md). The approved boards are in [designs](designs).

## Governing intent

**Official, easy, simplified, capable, reliable, human and purposeful.** Serious enough for enterprise, warm enough for every employee. Favor purposeful spacing, legible controls and visible affordances over ornamental visual trends.

## Foundations

- Canonical brand palette and logo rules: `06-brand/BRAND-STANDARDS.md`.
- Typography: Inter for headings and UI per approved board; use role-specific hierarchy rather than decorative serif pairings.
- White/ivory backgrounds with slate text; teal for key interaction/focus; ochre and aubergine for meaningful accents.
- No gradients, arbitrary glow, glassmorphism, generic dashed-arrow murals or decorative “AI” backgrounds.
- Color and semantic status must be separate token systems; warning cannot simply equal ochre brand color.

## Base components

Button; text field; searchable combobox; guided intake step; form sections; table/virtualized list; tabs; drawer; modal; tooltip; timeline; comment composer; assignee selector; approval decision; tag/badge; progress indicator; graph node/edge/inspector; notification; empty state; inline error; audit entry.

## Functional requirements

Each component needs keyboard interactions, focus states, reduced-motion handling, dark mode if supported, disabled/loading/error/empty variants, and usage guidance. Touch controls should meet platform guidelines and be tested on phone-sized screens.

## Motion

Animate transitions to clarify causality (workflow started, handoff, step completion) with restraint. Support `prefers-reduced-motion`. Never make progress look complete when a background action has only been queued.

## Visual QA

Test brand, responsive layouts, localization expansion, zoom to 200%, high-contrast modes, monochrome screenshots, dense data and empty/failed states. Record contrast ratios with tooling before finalizing exact token assignments.

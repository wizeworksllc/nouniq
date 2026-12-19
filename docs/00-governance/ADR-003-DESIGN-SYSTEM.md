# ADR-003 · SilicaUI for the localhost interface

Accepted by owner direction on December 11, 2026.

Account forms and the React workspace previously styled the same controls independently. Use SilicaUI for shared buttons, fields, status badges, feedback and cards. Apply NounIQ’s brand through a shared light and dark theme. The account page uses the library’s HTML classes and the four workspace views use its React components and CSS classes. Workflow layout and step geometry remain specific to NounIQ.

The CSS build adds Tailwind v4 to the local toolchain. Docker compiles and serves the CSS locally. When adding a React variant, include its generated class in the CSS source list and test the relevant workflow with keyboard and browser accessibility checks. See the [SilicaUI setup guide](https://silicaui.com/docs/getting-started/).

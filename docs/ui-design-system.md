# FLUXIAN — editorial instrument design

A shared visual language across Chinese and English home, profile, portfolio, materials, writing, resources and course screens. Existing content, routes and working interactions are preserved.

- Brand typography: IBM Plex Mono Regular, Chinese wordmark Glow Sans Light; proportional body font for reading.
- Palette: existing graphite, bone, rust and amber; amber is an emphasis and interaction color, not a background decoration.
- Structure: editorial lists, fine dividers and restrained spacing. Reserve bordered surfaces for documents and real interactive controls; avoid unnecessary shadows, glowing borders and nested cards.
- Components: shared project entry, deliberate status and method labels, quiet hover/press/focus behavior. Contact actions remain five 44px buttons.
- Mobile: narrow single column, compact top navigation, section segments, small project previews, bottom contact sheets, safe-area padding. Preserve full text and touch targets rather than hiding content.
- Print layouts and central black-hole geometry are not redesigned. Browser QA and deployment must still pass.

## Study archive manager
The authorized static manager at `/admin/resources/` loads the existing `/styles/site.css` and `/styles/brand-fonts.css` instead of maintaining a separate palette. It uses the same frame width, brand mark, IBM Plex Mono wordmark, Fluxian Glow body font, theme preference (`resume-theme`), fine rules and 44px controls. Administrative interaction styles remain scoped to the manager, with a compact file list, clear upload zone and mobile bottom-sheet dialogs. No black-hole canvas or decorative animation is added to the working interface. Existing authentication and publishing logic is unchanged; both themes are covered by browser QA.

# FLUXIAN product brief — agreed design decisions

## Product
A unified personal brand platform for research, creation and education. Academics, potential collaborators and readers have equal importance. The desired first impression is a creative interdisciplinary explorer, an independent creator and a rigorous researcher.

## Brand
FLUXIAN is primary; omit the real name from the home sidebar, retaining it in academic identity content. No profile portrait as a brand element; the existing black hole and nameplate express identity. Default dark, with a fully usable light theme. Existing card typography, palette and central gravity geometry remain.

## Home
An asymmetric two-column composition, a larger identity area at entry that settles into a smaller sticky reading state. The gravity field maintains its initial theme- and viewport-specific opacity throughout scrolling. On phones the inline chapter rail docks at the top while reading. Compact controls, magazine-like reading, motion reduced when the visitor prefers reduced motion.

Featured: benzene-replacement scaffold research, EngiFlow and ChemExam, in that order. Other projects remain available as a compact index and in the full archive. Feature content must describe real contributions and status; schematic previews are explicitly illustrations, not screenshots. No new lifestyle pages: personal interests are expressed through writing.

## Interior
High-density, accessible, editorial presentation. No duplicate routes or forced entrance animation. Keep original data, routes and factual boundaries. Release gate must pass.

## Brand voice and knowledge sub-brand (third interview)
- A short, thoughtful bilingual manifesto belongs in the home introduction; wording is subject to the owner's review. Avoid slogans that make unsupported claims or lengthen the hero unnecessarily.
- 硅基余烬 / Silicon Embers is an independent editorial and educational sub-brand under FLUXIAN. Reuse existing writing and resource routes; do not build a separate duplicate navigation or site. Give the publication an editorial identity while sharing the parent brand's accessibility, typography and theme system.
- Main navigation and important content must remain discoverable. Optional exploration may live in the gravity observatory and subtle interactive details, never behind required hidden gestures.
- Sound is opt-in only, muted by default, reversible and independent of theme. Brief, low-level physical feedback only, with no autoplay or sound required to understand an action. Store the visitor's preference locally; no third-party audio service.

## Content and tools (third interview)
- Project detail pages prioritize static original diagrams, approved screenshots, technical documents and clearly identified research status, contribution and verification. No embedded complex interactive molecular viewer or live software simulator is required for this release. No invented evidence or unpublished results.
- Prioritize a unified search and command palette with keyboard and visible touch entry, bilingual indexing and direct results for pages, projects, articles and learning resources. One search subsystem, no duplicated search UI. Prefer a build-time index, no server account or external API.
- Reading progress is local, device-specific and limited to long-form articles and courses. Restore only on explicit resume or clear visitor intent; preserve anchors and back navigation. No login, cross-device tracking or analytics required.
- Sequence: stable release and visual review; search/command palette; reading progress; optional audio and exploration polish. Evaluate each increment against mobile touch use, keyboard access, no-JavaScript fallback, reduced motion and performance. Do not implement speculative platform features.

## Implementation increment
The first functional increment adds the draft bilingual manifesto, publication imprint, a single keyboard-and-touch command palette and a generated public metadata index. No account, external API or unpublished source content is indexed. Search indexing includes public project summaries, article titles and metadata, resources and course modules. Reading progress and sound remain separate increments.

Reading progress now uses local path-specific state, a lightweight progress indicator and an explicit resume action on articles and course prose. It never auto-jumps on entry, and does not override deep links. Command palette tests cover actual index links, mobile access, escape/focus restoration, and keyboard theme action.

## Owner refinements
Keep the black hole at constant initial brightness; remove the legal name from the sidebar. Omit routine class and teaching liaison roles from public experience views. Do not display the main-site QR on any web page or printable resume; retain its static asset and the stable root URL for existing printed codes. Keep contact QR dialogs intact.

## Study archive
The public study archive lives at the top of the existing bilingual resources hub and is linked from the home learning section and search index. The build scans public/study-materials recursively, groups documents by their first folder, and exposes file size, format, preview (where supported), and direct downloads. No files are published until the owner places cleared materials in this public folder. Do not upload restricted course materials, exam papers, personal information, or third-party copyrighted work without permission.

Resource URLs are /resources/ and /en/resources/, containing only the study archive; template detail routes have been removed. The old nested resource URLs are removed, not redirected. The study archive appears first on the resource page.

## Core case studies
After the study archive release, the benzene-replacement scaffold research and EngiFlow detail pages gain bilingual question, workflow, validation, contribution and disclosure sections. Existing illustrative diagrams remain explicitly labeled. ChemExam keeps its actual published software release and parsing validation. No unpublished research data, fabricated metrics or invented screenshots are added.

## Next refinement without new evidence
Search includes ranked, normalized keywords, deduplicated destinations, descriptive result snippets and direct archive/portfolio shortcuts. Reading adds a generated contents panel from existing document heading IDs, a visible percentage and bounded local resume state. All other project facts and assets remain unchanged. Core software case pages use compact section navigation and editorial dividers. No new evidence is invented.

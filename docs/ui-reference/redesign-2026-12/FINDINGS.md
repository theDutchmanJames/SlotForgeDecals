# Redesign 2026-12: findings

This page brings together two reviews of Decals 0.8.0:

- a **design critique**: heuristics, UX laws, posture, excise and information architecture;
- a **design elevation** review: type, colour, space and surface.

Both reviews used 22 screenshots taken in an isolated workspace with the example sheet loaded. The preview is `index.html` in this folder, and nothing in the app has changed.

Context: a hobbyist making slot-car decals. They usually come back for sheet after sheet, and they work in long sessions with full attention (sovereign posture). That suits a dense, calm workbench, with colour kept for what matters.

## Design critique (how it works)

Severity runs from 1 to 4, where 4 means the user can't finish the task.

| # | Finding | Principle | Sev | Fix |
|---|---|---|---|---|
| C1 | Cut lines on the sheet are red dashed outlines, and so is the selection. With 22 decals, the one you selected doesn't stand out. | Von Restorff, H1 | 3 | Give the selection its own colour (blue) with handles. Draw cut lines as faint neutral dashes. |
| C2 | The floating Fit check covers the bottom-right of the sheet, where decals sit on a full page. | Fitts, H8 | 3 | Dock it: A puts it in the right panel, B puts it side by side with the sheet on the canvas. |
| C3 | The Car page lists every copy, so Roundel 27 appears 4 times, Forge Racing 4 times, and so on. You must scroll through 22 rows to find 6 decals. | Miller, H8 | 3 | List each decal once with ×4, and expand it to place each copy. |
| C4 | Settings opened from Print & share still highlights "Print & share" in the top navigation. | H1 (where am I?) | 2 | Clear the highlight while Settings or Help is open. |
| C5 | Red has five jobs: the brand, Export PDF, the active rail tool, step markers and Delete. | Von Restorff, H4 | 2 | Keep red for the brand and the one primary action per screen. Show active and selected states as neutral fills, and use blue for selection. |
| C6 | "Help F1" sits in the right panel's tab row as if it were a tab, and the top bar also has a Help icon. | H4, Jakob | 2 | Keep one Help, the one in the top bar. F1 still opens the drawer. |
| C7 | Snap and Guides are green toggles at the bottom of the making-tools rail. They are canvas settings, not tools. | Proximity, Common region | 2 | Move them to the canvas foot, next to zoom. |
| C8 | The editor's Library panel pages through 6 decals with ← 1–6 / 6 →. | Excise (navigational) | 2 | Let the panel scroll. Move Import and Export a decal pack into the panel's "…". |
| C9 | Look starts with Opacity under "Colour", followed by a second heading, "Colours". The two names sit one line apart. | Similarity, H4 | 2 | Make one Colour group: the swatches first, then opacity on the same row. |
| C10 | On Print & share, the way forward ("Next: test print") is a small grey button in an otherwise empty panel. | Goal-gradient, hierarchy | 2 | Make it the screen's primary button, under a short checklist of what passed. |
| C11 | "Ready to print" appears in the status bar, on the Export button area and on Print & share. That is three places for one status. | H8 | 1 | A keeps it in the status bar. B turns it into a badge on the Print step. |
| C12 | Monospace is used for words such as "not placed", not only for numbers. | Similarity | 1 | Use mono for measurements only, and set words in the UI font. |

## Design elevation (how it feels)

| # | Finding | Move |
|---|---|---|
| E1 | The condensed italic display face is used at four levels: the brand, page titles, panel section heads and card titles (FIT CHECK, COLOUR, STYLES). It shouts everywhere, so nothing stands out. | Use it only for the sheet name and page titles. Set section heads as 11 px semibold uppercase sans with wide tracking, in the muted colour. |
| E2 | Too many sizes in one view: 10, 11, 11.5, 12, 12.5, 13, 14, 15 and 19 px. | Use three working sizes (12, 13 and 15 px) plus the display size. |
| E3 | Spacing drifts: panels pad 12, 14 and 16 px, and gaps vary from 6 to 10 px. | Use a 4 px base and the steps 4, 8, 12, 16 and 24 px. Panels pad 16 and groups gap 12. |
| E4 | Borders and fills compete: panel, raised, line and line2 are all visible at once. | Separate the panels with one line colour. Raise only floating things: the bar, menus and dialogs. |
| E5 | Radii are mixed: 7, 8, 9, 10 and 11 px. | Use 8 px for controls and 12 px for cards and floating surfaces. |
| E6 | Light theme: the warm paper background is good, but the red accent on white reads as an error. | Use a deeper red (#c92424) for the primary action only. Selection is blue in both themes. |

## The two options

- **A · Calm workbench.** Everything stays where it is now; the layout from 0.8.0 is kept, and C1 to C12 and E1 to E6 are applied in place. This option involves little relearning and fits the "one home for each thing" rule.
- **B · One path.** The top navigation becomes the job itself: **Home**, then ① **Design**, ② **Fit on car** and ③ **Print**. Each step shows its state, such as "Print · ready".
  - The Fit check becomes a split view beside the sheet.
  - The Decal Library becomes the left panel's first tab, with "Open the full library" for tags and true size.
  - The Car step uses the same three-panel frame as the editor.
  - The status bar goes: its hints move to the canvas foot, and "ready" moves to the Print step.

# Exact cut lines, checked merges and better tracing (2026-12-21)

Steps 2 and 3 of the native engine plan (`../native-print-2026-12/REPORT.md`). Everything was measured against shapes with a known outline before it was chosen.

![Before and after](compare.png)

## What was built

- **Edges between the pixels** (`renderer/edges.ts`). A pixel on an edge is partly covered, and how much says where the edge runs. Cut lines and tracing both read edges this way.
- **Cut lines** (`renderer/cutlines.ts`). Clipper2 grows that edge by the exact offset, bridges small gaps and fills holes.
- **Merge & Cut** (`renderer/path-tools.ts`). paper.js still does the merge, because it keeps true curves. Clipper2 works out what the area must be; if paper.js is off, Clipper2's shape is used, with curves fitted through it.
- **Tracing** (`renderer/trace-core.ts`). Colours come from the flat parts of the picture only. An edge pixel is a mix of the colours beside it. Lines, curves and sharp corners are fitted through the edges found.

## Measurements

| Cut line, 1 mm offset, 20 pixels/mm | Before | Now |
|---|---|---|
| Disc, average distance from the exact line | 0.022 mm | 0.0016 mm |
| Disc, furthest | 0.059 mm | 0.005 mm |

| Tracing: share of wrong pixels (%, at 1600 px) | Before | VTracer | Now |
|---|---|---|---|
| Roundel, 600 px | 9.58 | 0.42 | 0.07 |
| Logo, 200 px | 1.13 | 0.32 | 0.27 |
| Logo, 600 px | 0.30 | 0.71 | 0.005 |
| Logo, JPEG | 1.15 (1,871 shapes) | – | 0.18 (17 shapes) |

VTracer was tested with the new colour step, each colour traced apart. The last column was measured just before the final clean-up; `tests/edges.test.cts` guards the limits.

Merge & Cut: about 23,700 random merges, many with shared edges. paper.js alone was wrong in 26; after the check, none were.

## Choices that differ from the plan

- **VTracer is not used.** Its curves were shifted by about half a pixel, with small nicks, and larger pictures came out worse than before.
- **Clipper2 is the JavaScript port** (clipper2-ts), not WebAssembly. The results are the same to 0.0002 mm; it is slightly slower, but WebAssembly would have needed a looser security rule in the app window.
- **ImageTracer is gone.** Sheets traced with it keep their shapes.

## Limits

- Lettering of about 15 pixels high or less still shows small bumps: there is too little in the picture.
- A photo becomes fewer, larger areas than before; choose **Fine** detail for more.
- Not tried on a physical cutter yet.

# Native print engine: test build (2026-12-21)

This test asks one question: can Decals write its own print PDF, with sharper white ink, a cut line a cutter can read, and CMYK? Nothing in the app has changed. The test lives on the `native-print-spike` branch, in `spike/`.

## The test

The example sheet was set up like this:
- clear decal paper;
- white backing under every decal;
- printed cut lines turned on;
- one extra decal that is a picture (PNG with transparency), since pictures go through white ink differently from vector artwork.

It was then printed two ways:

- **A · today:** the app's own export. Chromium writes an RGB PDF, Decals adds white ink as a 600 PPI pixel mask, and the cut line is a dark hairline printed in the colour inks.
- **B · native:** colour, white and cut lines are made separately and put together by `spike/native-pdf.cjs`. Ghostscript, which Decals already ships, then converts the result to CMYK.
  - **White ink:** the sheet is drawn a second time in white mode and printed by Chromium. Every colour in that layer becomes the RDG_WHITE spot colour.
    - Paths and text stay vector shapes.
    - A picture becomes a stencil made from its own transparency, at its own resolution.
  - **Cut lines:** a separate `CutContour` spot colour, 0.25 pt wide and overprinting. `CutContour` is the name Roland, Mimaki and other print-and-cut machines read as "cut here".
  - **Overprint:** both layers overprint, so the colour underneath stays untouched.

Ghostscript split each PDF into its separate inks, the way a printer's software (RIP) does. Those ink layers are what this report compares.

## What it showed

![White ink and cut line, 2400 dpi close-up](close-up.png)

| | A · today | B · native |
|---|---|---|
| **White ink edge** | Steps of 1/600 inch, visible on light colours on clear film | Smooth: vector at any size |
| **White ink coverage** | The same area: 99.4 % overlap at 150 dpi | |
| **Cut line** | A grey hairline printed in the colour inks | Its own ink, `CutContour`. It does not print, and a cutter reads it. |
| **Colour inks** | | Unchanged: less than 1/255 average difference per ink, which is today's hairline |
| **Colour space** | RGB, which the printer driver converts | CMYK, converted by Ghostscript (default profile). The spot inks stay spot inks. |
| **Pictures in white ink** | Resampled into the 600 PPI mask | A stencil from the picture's own transparency, at its own resolution |
| **Time for this sheet** | 1.0 s | 0.6 s, plus 0.6 s for CMYK |
| **File size** | 129 kB | 117 kB (RGB) · 104 kB (CMYK) |

![The inks of each PDF: A composite, A white, B white, B CutContour](ink-layers.png)

The PDFs are in this folder: `A-today.pdf`, `B-native-rgb.pdf` and `B-native-cmyk.pdf`. Acrobat's Output Preview, or a RIP, shows their inks one by one.

## What this test does not do yet

- **The cut line's shape is still traced from pixels.** You can see small steps in the close-up. Making it exact means computing the offset around the vector artwork with Clipper2 (C++ compiled to WebAssembly, the same approach as Anvil's engine). That is the next step, and the cutter would follow it most closely.
- **CMYK uses Ghostscript's default profile.** A real feature would let you choose your printer's or print shop's ICC profile, and could offer PDF/X-4 for print shops.
- **Gradients in the white layer:** the example sheet has none. A fade would print as solid white, which is what backing should do; this still needs a test.
- **The PDF's title** still reads "sf-native-….html", which is cosmetic.
- **Multi-page sheets and slices** were not tried. The code handles each page the same way.

## Built on 2026-12-21

The engine is now in the app (`src/white-pdf.cts`), with three corrections to this test:

- **Fades had no white ink at all** in the test's code. It searched for colour operators by pattern and missed Chromium's `/Pattern cs/P3 scn`. The app reads the operators one by one.
- **Masks, patterns and soft edges** in imported artwork cannot become plain shapes. A page with one gets a 600 PPI mask, as before.
- **CutContour** prints as a thin magenta line on a printer that does not know spot colours.

`tests/native-print.cts` compares the white ink in the saved PDF with the sheet.

## The way forward, if we build it

1. **Print engine (this test, finished):** vector white ink, a CutContour layer, overprint, and an option for CMYK with an ICC profile you choose.
2. **Exact cut lines with Clipper2:** offsets and merges to a hundredth of a millimetre, for the PDF, the cutter export and Merge & cut.
3. **Better tracing with VTracer:** smoother curves when a picture is turned into vector shapes.

All three run as WebAssembly or with tools Decals already ships, so the six downloads and the release workflow stay as they are.

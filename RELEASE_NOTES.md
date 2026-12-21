# SlotForge Decals 0.10.0

A new engine for printing, cutting and tracing: sharper white ink, exact cut lines, and pictures that trace into clean shapes.

## What's new

- **Sharp white ink:** the white in the PDF is now vector shapes that follow each decal, instead of a 600 PPI pixel mask. Pages with imported artwork that has masks, patterns or soft edges still use the mask.
- **Exact cut lines:** smooth lines at the exact distance, without the small steps they had.
- **Better tracing:** true colours, round curves and sharp corners, also from small, blurred or JPEG pictures, in far fewer shapes. Photos give fewer, larger areas than before; choose Fine for more detail.
- **Turn into shapes:** make a text or a flat-coloured logo into shapes you can edit point by point, merge or cut, such as a number cut out of a plate.
- **CMYK:** save the PDF in RGB for a home printer or CMYK for a print shop, with the standard colour profile or your own.
- **CutContour:** cut lines can go into the PDF as a CutContour spot colour for print-and-cut machines. A home printer prints that line in thin magenta.
- **Fit by shape to save paper:** in Auto-arrange, moves round and slanted decals closer together, each still the full gap apart.
- **Pull white in:** make the white under the colours up to 0.5 mm smaller, so no white rim shows if the inks land slightly apart.
- **Warp stays vector:** flat-coloured decals stay sharp at any size after warping. Pictures and fades still become a 600 dpi picture.
- **Remove background:** leaves no pale rim around the artwork.
- **Merge & cut:** checks every result, so shapes that touch or share an edge always come out right.
- **A true White ink preview:** it shows exactly where the white prints, not a box around each decal.
- **"Too close" checks:** measure between the real shapes, so round decals no longer give false alarms.

## Please note

White ink, CutContour and CMYK were checked in the PDF files themselves, but have **not been tried on a real white-ink printer or cutting machine** yet. Test on a small piece first, and tell us how it went.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.10.0 open in 0.9.2, except sheets with a warped decal made in 0.10.0: keep those in 0.10.0. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **214 unit tests** and **53 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

# SlotForge Decals 0.6.0

Your own cars saved for every sheet, logos that stay readable when mirrored, a loupe, and vector logos that arrive as separate layers.

## What's new

- **My cars:** save your own model (photos and size) once and use it on any sheet, from Your car on the Car page.
- **Keep readable when mirrored:** a switch in the Decal tab; Mirror and Other side leave that decal or part unflipped.
- **Keep parts readable:** for a flat picture, mark the lettering or badge; mirroring flips the rest and keeps those parts.
- **Loupe:** press Z for a lens that magnifies the sheet under the pointer; size and zoom next to the zoom buttons.
- **Logos in layers:** SVG, PDF and EPS logos are split into their parts on import; fold a group open in the Layers tab.
- **Parts in the Layers tab:** hide a part, keep it readable, delete it, or click it to edit it in its group.

## My cars

- Measure photos of your own model as before, then **Save this car to My cars**. It sits below the nine included cars, ready to click on any sheet, rename or delete.
- Changed a saved car on a sheet (another photo, new measurements)? **Update** puts the change into My cars, or **Save as a new car** keeps both.
- Each saved car is stored once in your workspace, so its photos stay out of every autosave. Complete backups keep them. Sheets keep their own copy of the car they use.

## Mirroring that keeps lettering readable

- **Keep readable when mirrored** works for any decal, and for each part of a group: it moves to its mirrored place but is not flipped.
- **Keep parts readable…** is for flat pictures (JPG, PNG): drag ovals or rectangles over the parts to keep, with a live preview of the mirrored result. Everything inside a marked part stays as it is, so it works best for a badge or lettering with its own background around it. Mirroring again gives back the original picture.

## Split into parts and foldable layers

- The Import bay's **Split into parts** is on by default and remembered. Each part keeps its colours, gradients and styles, and the logo looks exactly as before.
- A file stays whole when splitting could change it, and the Import bay says why: one piece, more than 20 pieces, pieces that share shapes or blend into each other, and traced pictures.
- In the Layers tab, a group's arrow shows its parts, the top one first. Hidden parts are not printed; ungrouping shows them again.

## Fixes

- The update check no longer builds a github.com/null link when it remembers a release but cannot tell where releases are published.
- Mirroring stores a rotation of 0 as 0.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.6.0 open in 0.5.x and the other way round; there, hidden parts show again and readable parts are mirrored like the rest. An older version cannot make a complete backup while My cars holds a car. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **184 unit tests** and **44 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

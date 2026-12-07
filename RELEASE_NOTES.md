# SlotForge Decals 0.9.0

A calmer workbench: the sheet is easier to read, the car no longer covers it, and every control sits where you would look for it.

## What's new

- **Blue selection:** the decal you select is outlined in blue, and cut lines on the sheet are faint grey dashes, so one decal stands out among many.
- **Fit check docked:** the car preview sits at the foot of the right panel instead of floating over the sheet.
- **Car page, one row per decal:** copies of a decal are one row with ×4; open it to place each copy.
- **Snap and Guides by the zoom:** they moved from the tool rail to the bar under the sheet.
- **The library scrolls:** the editor's Library panel loads more decals as you scroll, instead of paging with ← →.
- **One Colour section:** the Look tab shows a decal's colours, then its opacity, under one heading.
- **Quieter colour:** red is kept for the brand and the main button; active tools, tabs and steps are grey, and Delete turns red only when you point at it.
- **Clearer next step:** "Next: test print" on Print & share is the main button.
- **Calmer headings:** panel headings are small plain capitals; the bold title type is kept for page titles and the sheet name.
- **One Help:** the Help button left the panel tabs; use the ? in the top bar or press **F1**.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.9.0 open in 0.8.0 unchanged. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **200 unit tests** and **51 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

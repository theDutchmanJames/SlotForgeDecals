# SlotForge Decals 0.9.2

Help on every page, in the same style as SlotForge Anvil and Frame.

## What's new

- **A help header on every page:** Workshop, Car, Decal Library, Print & share and Settings open with their name, a line in plain words and a **? Help F1** button. On Print & share the line follows the step you are on.
- **In the editor too:** the right panel has the same header, and it follows the tab, the tool and the decal you select.
- **Help opens on the right:** the page makes room for it, so it no longer covers the steps on Print & share. In the editor the left panel steps aside, so the sheet and the Decal tab stay in view. **F1** or the button closes it again.

## What's fixed

- **Dragging on the Car page:** in a window too short for both car views, a decal could land slightly off from where you dropped it.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.9.2 open in 0.9.1 unchanged. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **201 unit tests** and **51 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

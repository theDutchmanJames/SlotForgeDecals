# SlotForge Decals 0.10.1

Faster with full sheets and large libraries, and a proper app icon on Linux.

## What's new

- **Faster Car page:** with 120 decals on the sheet, a change shows about seven times sooner. The page also keeps its scroll position when you change something.
- **Faster Print & share page:** only the decals that changed are drawn again.
- **Faster Decal Library:** with thousands of decals, tag shelves open much sooner and clicking a favourite no longer counts the whole library again.
- **Favourites:** clicking a star twice quickly now turns it on and off again.
- **Linux:** the app icon now comes in every standard size, so desktops that showed a blank icon can find it.

New in 0.10.0: the engine for white ink, cut lines, CMYK and tracing. See the [0.10.0 release notes](https://github.com/theDutchmanJames/SlotForgeDecals/releases/tag/v0.10.0).

## Please note

White ink, CutContour and CMYK were checked in the PDF files themselves, but have **not been tried on a real white-ink printer or cutting machine** yet. Test on a small piece first, and tell us how it went.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.10.1 open in 0.10.0. They also open in 0.9.2, except sheets with a decal warped in 0.10.0 or later. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **214 unit tests** and **54 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

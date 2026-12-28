# SlotForge Decals 0.10.2

Decals remembers where you save.

## What's new

- **Exports open in your last folder:** PDFs, SVGs, shared sheets, decal packs and cutter packages start in the folder you exported to last, also after a restart.
- **Backups remember their own folder:** a backup on a USB stick does not change where your next PDF goes. If a folder is gone, the window opens in the usual one.

## Please note

Coming from an older version? See what was new in [0.10.1](https://github.com/theDutchmanJames/SlotForgeDecals/releases/tag/v0.10.1) (faster pages and Library) and [0.10.0](https://github.com/theDutchmanJames/SlotForgeDecals/releases/tag/v0.10.0) (the engine for white ink, cut lines, CMYK and tracing).

White ink, CutContour and CMYK were checked in the PDF files themselves, but have **not been tried on a real white-ink printer or cutting machine** yet. Test on a small piece first, and tell us how it went.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.10.2 open in 0.10.0 and 0.10.1. They also open in 0.9.2, except sheets with a decal warped in 0.10.0 or later. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **217 unit tests** and **55 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

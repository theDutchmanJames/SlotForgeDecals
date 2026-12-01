# SlotForge Decals 0.5.0

Decals is now built in TypeScript, checked as strictly as SlotForge Livery and Circuit. It works and looks the same as 0.4.0, with two small fixes.

## What's new

- **Clearer cutter export:** a picture too large for the computer's memory now says so and suggests closing other apps, instead of a confusing error.
- **Example sheet:** its starter decals always come out in the same order.
- **Under the hood:** the whole app is now TypeScript with strict checks, so mistakes are caught before a release.

## Under the hood

- Every part of Decals moved from JavaScript to TypeScript 7 (7.0.2): the screens, the data model, the background workers, the desktop side, the tests and the build scripts.
- Full strict mode everywhere, plus the four extra checks used in SlotForge Livery: unused names, unused parameters, missing returns and switch fall-through.
- The update check is Decals' own copy now, with Decals' names, instead of a shared file from SlotForge Circuit.
- Test copies of Decals open off-screen, so a test run no longer flashes windows across the desktop.
- The running code was compared line by line with 0.4.0's, and 18 screens were compared pixel by pixel: nothing changed for you apart from the two fixes above.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.5.0 open in 0.4.0 and the other way round. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **174 unit tests** and **41 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

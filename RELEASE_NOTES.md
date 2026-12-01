# SlotForge Decals 0.5.1

Apple Silicon Macs (M1 or newer) get their own download again. The app is the same as 0.5.0; this release fixes the build and its tests.

## What's new

- **Apple Silicon Macs:** a download for M1 and newer Macs again, missing from 0.4.0 and 0.5.0.
- **From 0.5.0:** a clearer message when a cutter picture is too large for memory, and the example sheet's decals always in the same order.

## Fixes in 0.5.1

- The Apple Silicon build's test of the car fit check failed because macOS shrank the test window to its small screen; the test now resizes the window and checks it worked, and keeps a screenshot if it fails.
- The macOS, Linux and EPS converter build scripts, and Start SlotForge Decals.cmd for running from the source, called the build scripts by their old names.

## Under the hood (from 0.5.0)

- Every part of Decals moved from JavaScript to TypeScript 7 (7.0.2): the screens, the data model, the background workers, the desktop side, the tests and the build scripts.
- Full strict mode everywhere, plus the four extra checks used in SlotForge Livery: unused names, unused parameters, missing returns and switch fall-through.
- The update check is Decals' own copy now, with Decals' names, instead of a shared file from SlotForge Circuit.
- Test copies of Decals open off-screen, so a test run no longer flashes windows across the desktop.
- The running code was compared line by line with 0.4.0's, and 18 screens were compared pixel by pixel: nothing changed for you apart from the two fixes above.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.5.1 open in 0.5.0 and 0.4.0, and the other way round. Back up first through **Settings → Backups → Back up now**.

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

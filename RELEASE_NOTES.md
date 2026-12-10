# SlotForge Decals 0.9.1

White ink now does what its switch says.

## What's fixed

- **White ink on means white in the PDF:** on clear paper, turning on **My printer prints white** gives every decal white backing, and each decal you add while it is on. Before, every decal stayed on Colour artwork until you changed it, so the PDF had no white at all.
- **Your choices stay:** set a decal to **Colour artwork** on its Print tab to leave it without white. Turning white ink off, or choosing white paper, takes away only the backing the app added; backing you chose yourself and white-only parts stay.
- **Already have a sheet with white ink on?** Turn it off and on again on Print & share to give every decal white backing, then save the PDF again.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.9.1 open in 0.9.0 unchanged. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **201 unit tests** and the desktop suites for white ink, printing and slicing, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

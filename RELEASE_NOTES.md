# SlotForge Decals 0.8.0

Easier to find your way: everything you do with a decal is in the bar above it, its settings are in three short tabs, every action has one name, and named versions replace Save.

## What's new

- **The bar above a decal:** Duplicate, Mirrored copy, Repeat, Align, Warp and Recolour as words, the decal's own edit first, and the rest behind "…".
- **Look, Size and Print:** the Decal tab holds the decal's settings in three short tabs and remembers the one you used.
- **Named versions:** every change is saved; click the save line under the sheet's name (or press Ctrl+S) to keep a version with a name.
- **One name per action:** the same words in buttons, menus, Help and Find (Ctrl+K).
- **Smaller fixes** from a usability review of the whole app.

## The bar above a decal

- Select decals and the bar above them holds everything you can do with them. It starts with the decal's own edit: **Edit vector**, **Edit points**, **Adjust shape** or **Crop & background**.
- With several decals selected, **Group** comes first.
- **"…"** holds the rarer actions: tracing, outlines, readable parts, **Save to library**, **Move to page…**, **Bring forward**, **Send back** and **Lock**. A locked decal shows **Unlock** in the bar.
- In a narrow window the bar shows only the icons; point at one to see its name.

## The Decal tab

- **Look:** the text and typeface, colour with fades and outlines, the colours inside a logo, and styles.
- **Size:** width and height in millimetres, place and rotation.
- **Print:** the ink, the cut line and **Keep readable when mirrored**.
- The Tools section and the Back, Forward and Lock buttons at the bottom are gone; they are in the bar.

## Named versions

- There is no Save button: the line under the sheet's name says when the sheet was last saved, such as "Saved just now".
- Click it, or press **Ctrl+S**, to see the sheet's versions. Give this moment a name, such as "Race day", and **Keep** it.
- **All versions** opens the sheet's history in the Workshop, where each version shows its name and **Open a copy** brings it back without changing the sheet.

## One name per action

- The tool rail holds only the tools for making artwork. **Image** is now **Artwork**.
- Slice is now **Print part of a page**, in the Pages tab and on the Print on decal paper step.
- The rail's Arrange button is gone. **Align** is in the bar and the Layout tab, and **Auto-arrange** is in the Layout tab.
- **Mirrored copy** replaces "Other side" and "Add mirrored copies", and **Flip** replaces "Flip top / bottom".
- **Import a decal pack** and **Export a decal pack** replace "Import decals" and "Export decals".
- **Open another sheet…** replaces "Open a saved sheet…", and the Workshop is the one place that holds your sheets.
- Help and Find use the same names, and Help has a new article on the bar above a decal.

## Fixes

- An empty sheet says **Nothing to print yet** instead of "Ready to print", in the status bar, the Export menu and Print & share.
- The Shapes, Text and Numbers panels close with Esc or a click elsewhere. A picked shape still lands where you click on the sheet.
- Find (Ctrl+K) lists the tools whose name holds your words first.
- The status bar says "1 decal on page 1" instead of "1 decals".

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.8.0 open in 0.7.0, where version names are not shown. Back up first through **Settings → Backups → Back up now**.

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

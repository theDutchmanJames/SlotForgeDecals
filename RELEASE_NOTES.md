# SlotForge Decals 0.7.0

Colour fades and double outlines, smart guides, saved styles, warp, and a new Help & Guides with an F1 drawer.

## What's new

- **Colour fades:** a drawn shape or text can fade into a second colour in any direction, fade out from the middle, or fade into nothing.
- **Second outline:** a second outline around the first in its own colour, as on racing numbers.
- **Smart guides:** while you drag, decals line up with the other decals, the page middle and the margins, and equal gaps snap too.
- **Styles:** save a decal's look once, then give other decals that look in one click.
- **Warp:** bend, perspective, slant or wave a decal, with a live preview.
- **Help & Guides:** a searchable Help window with step-by-step guides, and F1 for help on whatever you are using.

## Fades and outlines

- Under **Colour** in the Decal tab, **Fade** runs the fill into **Fade to** at any angle (0° is left to right, 90° top to bottom). **Radial** fades out from the middle.
- A slider sets where the two colours meet. **Fade into nothing** fades the fill out.
- White ink under a fade stays solid.
- **Second outline** adds an outline around the first, in its own width and colour. Both outlines stay inside the decal's size and grow with it.

## Smart guides

- The edges and middles of what you drag snap to the other decals, the page's middle and its margins. A pink line shows what they line up with.
- Equal gaps snap too, beside two decals or half-way between them.
- Turn it off with **Guides** on the tool rail, or hold **Alt** to move freely for a moment.

## Styles

- Select a shape or text that looks right, then under **Styles** choose **Save this look as a style**.
- A style keeps the colours, fade, both outlines and the opacity. For text it also keeps the typeface, bold, italic and spacing.
- Select other decals and click the style. Groups pass it on to their shapes and text. Pictures and logos keep their own look. Ctrl+Z undoes it.
- Styles are there on every sheet, up to 24 of them. The × deletes one.

## Warp

- Select a decal and choose **Warp** under Tools in the Decal tab. Pick **Bend**, **Perspective** (with its narrower end), **Slant** or **Wave**, and set the amount.
- The warped decal prints as a sharp 600 dpi picture and keeps its original.
- **Adjust warp** changes the warp. **Remove warp** brings the original back, so you can change its colours or text and warp it again.

## Help & Guides

- The **?** in the top bar opens Help & Guides. It has search, topics in nine groups that follow the app, and 58 articles that each start with a short summary in plain words.
- The start page walks through a first decal sheet in five steps, and each step ticks itself off as you go.
- Many articles end with an **Open** button that takes you straight to that tool, tab or page.
- **F1** opens a drawer with the article for what you are doing: the page, tool, tab or selected decal. It takes the place of the left panel and follows along as you work. F1 again or Esc closes it.
- A **? Help** pill beside the Decal, Layout and Sheet tabs, and in windows such as Warp, Outline and the Import bay, opens Help too. Over a window, Help opens on top and you return to the window when you close it.
- Find (Ctrl+K) also lists matching Help articles.
- Help is no longer a tab in Settings. The old topics and how-tos are now part of the articles.

## Fixes

- Pictures no longer show an unused fill colour swatch in the Decal tab.

## Updating and installing

Your saved sheets and decals remain in **Documents/SlotForge Decals**, outside the application. Sheets from 0.7.0 open in 0.6.0. There, fades and second outlines are not shown, and warped decals show as their warped picture. Back up first through **Settings → Backups → Back up now**.

| Computer | Installer | Portable |
| --- | --- | --- |
| Windows x64 | Setup-x64.exe | Portable-x64.exe |
| Intel Mac | mac-x64.dmg | mac-x64.zip |
| Linux x64 | linux-amd64.deb | linux-x86_64.AppImage |
| Linux ARM64 | linux-arm64.deb | linux-arm64.AppImage |

The Windows installer installs for your user account only, lets you choose the folder and never deletes your workspace when uninstalling. Apple Silicon downloads are added after their separate build passes. Mac builds require macOS 15 or newer. Windows builds are unsigned; Smart App Control may block them. Mac builds are ad-hoc signed, not Apple-notarized. Updates are never installed automatically.

## Verification and sources

Local verification passed **199 unit tests** and **49 desktop suites**, all with workspaces isolated from user data, and the TypeScript checks pass in all four projects.

Licensed under **AGPL-3.0-or-later**; application source, corresponding Ghostscript and MuPDF sources, revision records and build instructions accompany the release. Bundled components retain their notices in THIRD-PARTY-NOTICES.txt.

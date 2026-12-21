<p align="left">
  <img src="assets/icon.png" alt="SlotForge Decals icon" width="96" align="right">
  <img src="docs/images/slotforge-brand.png" alt="SlotForge — Slotcar App Collection" width="400">
</p>
<br clear="both">

# SlotForge Decals

**Create decals. Check the fit. Print at the right size.**

SlotForge Decals is a desktop app for preparing printable slotcar decals. Import your own artwork, add text and shapes, set exact dimensions, and arrange everything on A4, A5, US Letter, 4×6-inch or custom-size sheets. Check your designs against a car reference, then export a PDF for your home printer or print shop.

Build a reusable decal library and share editable designs with other enthusiasts. **Everything runs locally, without an account.**

[Download Decals](https://github.com/theDutchmanJames/SlotForgeDecals/releases/latest) · [See the app](#pictures-of-the-app) · [Explore the features](#features-and-functionality) · [How to install](#how-to-install) · [Report a problem](#reporting-problems)

## SlotForge App Collection

SlotForge Decals is part of the **SlotForge App Collection**—apps for running your races, designing and 3D printing tracks, bodies and chassis, managing your cars, designing their appearance and exploring their performance.

- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeTiming/main/build/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Timing](https://github.com/theDutchmanJames/SlotForgeTiming)** — Time laps, manage races and championships, and create custom race displays for analogue slotcar tracks.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeGrid/main/build/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Grid](https://github.com/theDutchmanJames/SlotForgeGrid)** — Race management for digital tracks with Slot.it oXigen and Carrera Digital: control the cars and race up to 39 of them.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgePaddock/main/assets/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Paddock](https://github.com/theDutchmanJames/SlotForgePaddock)** — Organize your slotcar collection, photographs, parts, setups and maintenance in a virtual garage and workshop.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeCircuit/main/app/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Circuit](https://github.com/theDutchmanJames/SlotForgeCircuit)** — Design slotcar tracks, including routed and FreeForm layouts, and export track data for Timing's Live Tracker.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeFoundry/main/assets/slotforge-foundry.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Foundry](https://github.com/theDutchmanJames/SlotForgeFoundry)** — Turn slotcar track into printable parts, plan a layout and edit any STL.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeAnvil/main/desktop/build/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Anvil](https://github.com/theDutchmanJames/SlotForgeAnvil)** — Turn any car model into a light, printable slotcar body.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeFrame/main/desktop/build/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Frame](https://github.com/theDutchmanJames/SlotForgeFrame)** — Design a printable slotcar chassis and motor pod around your wheels, motor and gears.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeTelemetry/main/assets/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Telemetry](https://github.com/theDutchmanJames/SlotForgeTelemetry)** — Explore gearing, motors, tyres and weight, compare setups, and analyse recorded lap times.
- <img src="https://raw.githubusercontent.com/theDutchmanJames/SlotForgeLivery/main/assets/icon.png" alt="" width="24" height="24" align="absmiddle"> **[SlotForge Livery](https://github.com/theDutchmanJames/SlotForgeLivery)** — Plan paint schemes, stripes, race numbers and decals on editable 2D car templates.

Visit each app's repository for its features, downloads and getting-started guide. Circuit was previously called SlotForge Track Builder; its repository is now SlotForgeCircuit.

## Pictures of the app

<table>
  <tr><th width="50%">Sheet editor · dark theme</th><th width="50%">Sheet editor · light theme</th></tr>
  <tr>
    <td><a href="docs/screenshots/editor.png"><img src="docs/screenshots/editor.png" alt="Dark-theme sheet editor with racing decals, a reusable library and car reference" width="100%"></a></td>
    <td><a href="docs/screenshots/editor-light.png"><img src="docs/screenshots/editor-light.png" alt="The same example decal sheet and library in the light theme" width="100%"></a></td>
  </tr>
</table>

[![Enlarged car preview showing a racing-number decal and its printed width and height controls](docs/screenshots/car-preview.png)](docs/screenshots/car-preview.png)

*Actual app screenshots using the included example artwork. Click any image for a closer look. The car preview is a 2D sizing reference; confirm the fit on your model with a plain-paper proof.*

## Features and functionality

### Bring your own artwork

**Start with the logos, numbers and graphics you want on your car.** Import **PNG, JPEG, WebP, SVG, EPS and PDF**, or drag a file onto the sheet. Every import opens the **import bay** (redesigned in November 2026), one window with its steps down the left:

- **Choose pages:** for a PDF or EPS with several pages, every page as a thumbnail. Each chosen page becomes its own decal, cropped to its artwork or kept as the whole page.
- **Clean up** (bitmaps): crop by dragging on the picture and make the background see-through. A plain background is found for you; drag the line under the picture to compare with the original.
- **Image or vector** (bitmaps): keep the bitmap, or trace it as a logo or with fine detail.
- **Size & place:** the decal on your car while you set its millimetres, with quick sizes for a door number, bonnet, side logo or windscreen, the file's own size, a size from another scale (such as a full-size car), and one, two (both sides) or four copies. Bitmaps show their print quality as you size them.

Every step but the last is optional. The Decal tab's **Crop & remove background** and **Trace image to vector** open the same window on a decal already on the sheet.

Supported SVG paths, gradients, clipping, masks and symbols retain their vector detail. EPS and PDF conversion runs locally through bundled Ghostscript and MuPDF. Complex vector files with unsupported effects may need preparation in their original editor; external resources and unsafe content are rejected with an explanation.

The app identifies artwork as **Raster**, **Vector**, **Traced vector** or a mixture, so you can see what you are working with. Bitmap portions remain bitmap images even when included in an SVG or PDF.

### Prepare images and trace them into vectors

Crop a photograph or logo, remove a plain background colour connected to its edges, and trim empty transparent borders. Preview against transparent, light or dark backgrounds. Cropping preserves the artwork's physical scale, and the original image remains available for restoration.

Use **Trace image to vector** (or the import bay's Image or vector step) to turn a bitmap into editable vector paths:

- Compare the original and traced previews side by side or as an overlay, with linked zoom and scrolling.
- Adjust the colour count, detail level and transparency threshold.
- Refine the result by replacing colours or removing unwanted shapes.
- Apply it to the existing decal or add a separate vector copy.
- Undo the change, refine it later or restore the retained image.

Tracing works best for logos, numbers and flat-colour graphics. Photographs, gradients and soft edges are approximated; tracing cannot recover detail missing from the original. Background removal is intended for plain backgrounds, rather than automatic subject selection.

### Create text, shapes and racing graphics

Build your own designs directly on the sheet:

- Make artwork on the sheet (redesigned in November 2026): **Text**, **Number** and **Shape** on the tool rail open a flyout of styles. Click the sheet to put one there, drag to draw it at a measured size, or press Enter to add it in free space.
- Type text straight on the sheet, with a small bar for font, bold, italic, bend, spacing and colour; double-click text to type in it again. Choose any font installed on your computer or import a font file; chosen fonts are embedded in the sheet, so PDFs and shared files keep them.
- Pick colours with an eyedropper or from quick swatches of your recent colours and the colours already on the sheet; set opacity with a percentage slider.
- Draw rectangles, circles, triangles, lines and racing stripes, with colour and outline controls.
- Create racing-number roundels, oval plates and rectangular plates, individually or as matching pairs, or for a whole grid at once (for example numbers 1-30, 44, 51), laid out in rows from where you click.
- Recolour a design in the Decal tab: every colour in the selected decals, including inside SVG artwork, is listed; click one and pick a new colour for team variants. Ctrl+Z undoes it.
- Add a silhouette outline around imported artwork, following its outer edge and transparent cut-outs.
- Combine elements into a group, then edit individual parts—including nested groups—without rebuilding the design.

**Edit Vector Artwork** works over the sheet itself: click shapes in the artwork or in the shape list beside it to select and remove white backgrounds, with preview backgrounds, zoom, undo/redo and a retained original you can restore later. White details stay intact unless selected; SVG artwork stays vector.

Groups keep text and shapes editable. Silhouette outlines retain the source artwork and can be adjusted or removed; a bitmap with a vector outline still contains a bitmap. Save a finished design to the library when you want to reuse it.

### Size decals in millimetres or model scale

**A decal's width and height are its printed dimensions.** Enter the size directly, use confirmed physical dimensions from a vector file, or convert from a known original size and model scale.

For example, a 24 mm-wide decal made for 1:24 becomes 18 mm wide at 1:32. The scale controls can resize selected artwork or the whole sheet's artwork; library copies convert from their saved reference scale. Existing decals keep their dimensions when you choose a new target scale during import.

A scale such as 1:32 cannot determine a logo's size on its own: you still need a physical width or a known reference. Use **Keep proportions** to resize width and height together, or turn it off for independent adjustments.

### Check the fit on your car

The **Car** page (redesigned in November 2026, next to the Editor in the top bar) shows the whole livery on the side and top views at once, every decal at its printed size:

- **Every decal of the sheet** is listed with SIDE / TOP marks for where it sits. Drag one from the list onto the car, or choose it and press **Place**.
- **On the car**, drag a decal to move it and drag a corner to resize it. Resizing changes the decal on the sheet too: one decal, one size. Each change is one undo step, and Esc cancels a drag. **Take off** (or Delete) removes a decal from the car, never from the sheet.
- **Your car** picks one of nine built-in cars — modern GT, classic endurance GT, touring saloon, rally hatchback, Group C prototype, classic formula car, modern formula car, modern endurance prototype or stock car — sized from the real car's length at your model scale. Type your model's length and height straight onto the drawing, and its width.
- **Your own model:** load a straight-on side or top photo, click its nose and its tail, and type how long your model is. The photo is cropped to the car and sized to that length.

The **fit check** in the corner of the editor still shows the selection on the car while you work; its arrow opens the Car page and its gear opens Your car. Placements on the car are saved with the sheet.

The supplied cars are illustrative. This is a **2D sizing aid**, not a measured template for every model, a 3D wrap or a simulation of stretching around curved bodywork. Print a plain-paper proof and check the final fit on the actual shell.

### Arrange sheets without changing decal sizes

Choose the paper size and portrait or landscape under **Sheet & paper** in the right-hand panel.

| Paper | Portrait dimensions |
| --- | --- |
| **A4** | 210 × 297 mm |
| **A5** | 148 × 210 mm |
| **Photo 4×6 in** | 101.6 × 152.4 mm |
| **US Letter** | 215.9 × 279.4 mm |
| **Custom** | any size from 50 to 600 mm |

Every page in a project uses the same paper size. Changing paper preserves decal dimensions and positions; review anything that no longer fits on a smaller sheet.

- Drag a selection rectangle or use Ctrl/Command/Shift-click to select several decals.
- Move, resize, rotate, mirror, group and layer artwork. Lock finished placements and use up to 200 undo/redo steps while editing.
- Copy, cut and paste decals with Ctrl+C / Ctrl+X / Ctrl+V, also between sheets. Paste a copied image, screenshot or SVG code to import it. New artwork is placed in free space on the page.
- Add a mirrored copy for the other side of the car: directional graphics flip, editable text stays readable (lettering inside imported logos is mirrored too).

The **Layout** tab in the right panel (redesigned in November 2026) holds every layout tool, each with exact numbers and a preview before anything changes:

- **Align & space:** align edges or centres to the selection, the page or the margins; distribute equal gaps; or set an exact space between decals, with a note whether it is enough for the sheet's cutting gap.
- **Repeat:** rows and columns of copies with separate gaps, shown as ghosts on the sheet and flagged when a copy would land on another decal. **Most that fit** fills up to the margins; **Fill the free space** puts copies everywhere they fit on the page.
- **Pages:** every page with how full it is; move the selection to another page or a new one.
- **Auto-arrange:** pack this page, all pages or just the selection at original sizes, largest first, in layer order or by name, with mirrored copies kept next to their original. A before/after preview shows the result first; locked decals stay where they are.

**Arrange** in the tools, and Repeat and Arrange… above the selection, open the matching section.

Millimetre rulers, printable margins and cutting gaps help organise the sheet. **Print notes** in the status bar and the Export menu flag artwork outside the margins, insufficient cutting space, low-resolution images and white-ink settings that need attention. The sun or moon button at the top right switches between the light and dark themes.

### Save or print part of a sheet

Choose **Slice** in the tools to draw a rectangle over the current page. Enter its left and top position, width and height in millimetres for precise control. Choose **Clip at boundary** to keep exactly that rectangle, or **Expand to include whole decals** to avoid cutting through artwork.

- **Save to library** keeps the slice as one reusable decal, including its transparent background, relative positions, text, vectors, embedded images, fonts and individual white-ink settings. Give it a name and optional tags, then share it through a normal .sfdecal pack.
- **Print this area…** previews a PDF with the original A4, A5 or Photo 4×6 paper size. Only the selected area prints, in its original position.
- **Export cropped PDF…** previews a custom-sized PDF whose page matches the slice, with no rescaling of the artwork.

The original sheet stays unchanged. Saved slices can be moved, rotated and resized as one decal; edit the original artwork before making a replacement slice. Library placement follows model scale, so use the same scale to retain the saved millimetre dimensions. Files containing slices need a version of SlotForge Decals that supports slicing.

Print the PDF at **Actual size / 100%**. Custom paper sizes and physical offcuts depend on your printer’s supported sizes, feed direction and margins; slicing does not position or feed an offcut automatically.

### Print & cut with a cutting machine or by hand

Under **Sheet & paper → Cut lines**, choose whether cut lines **follow each decal's shape** or form a **rectangle**, and set the offset around the artwork (default 1 mm). Nearby parts such as letters share one cut line, holes are not cut, and dashed lines on the sheet preview the result. Single decals can override the sheet setting.

**Export for cutter…** saves a folder with step-by-step instructions for your machine:

| Machine | Files |
| --- | --- |
| **Silhouette Studio** (including the free Basic edition) | A 300 DPI PNG per decal with a white cut border, plus a page PNG and DXF cut lines for the exact layout |
| **Cricut Design Space** | The decal PNGs for Print Then Cut, plus an SVG of each page with print and cut layers |
| **Brother ScanNCut** | An SVG of each page with print and cut layers for CanvasWorkspace Print to Cut, plus the decal PNGs |

Inkjet printers print white as no ink, so the white border stays invisible on the decal while the cutter software traces it. The cutter software adds its own registration marks. For cutting **by hand** or scanning a printed sheet with a ScanNCut, enable **Print cut lines in the PDF**. These files have been checked for size and structure, but not yet on every machine: test on plain paper first.

### Export PDFs and check your print size

**Export PDF** produces pages at the selected paper dimensions and orientation. Supported vector artwork, text and shapes remain vectors; imported bitmap content remains raster. Export individual decal artwork as SVG when you need a reusable graphic.

**Print & share** in the top bar (redesigned in November 2026) walks through printing step by step, with the printed page always in view:

1. **Check the sheet:** every problem (outside the margin, too close to cut, a soft picture, white ink needed) is numbered on the page, with a one-click fix such as *Move inside the margin* or *Move to free space*. Ctrl+Z undoes a fix.
2. **Test print:** save the plain-paper proof, print it at **Actual size / 100 %** with **Fit to page** off, and measure the reference bar. Answer *Yes* once it measures right; *No* explains which printer settings shrink prints.
3. **Print on decal paper:** clear or white paper, white ink and its spot name, printed cut lines, and the artwork types in the PDF; then **Save the PDF**.
4. **Cut out:** by hand (the PDF with cut lines) or a package for Silhouette, Cricut or ScanNCut, with the cut line style and offset.

**Export PDF** opens step 3; the print notes in the status bar open step 1.

Proofs use 100 mm reference bars, with a 50 mm bar on the short side of a Photo 4×6 sheet. A PDF preserves page dimensions, but your printer settings still determine the final physical output.

### Prepare artwork for white-ink printing

For a printer or print shop that supports white ink, enable the option under **Sheet & paper**, enter the required spot-colour name, and choose **Colour + white backing** or **White ink only** for each decal.

The PDF includes a named white separation in vector shapes (a 600 PPI mask for pages with imported masks, patterns or soft edges). Confirm the spot name, ink order and appearance with your print shop. This has passed PDF structure checks but has **not been validated on a physical white-ink printer**. **RGB** keeps the artwork's colours; **CMYK** converts the PDF with the standard profile or an ICC profile you choose; it is not certified PDF/X or a contract proof. Cut lines can be a printed line or a **CutContour** spot line for print-and-cut machines.

### Shapes, patterns and clearer editor controls

The **Shape** flyout has rectangles, ellipses, triangles and lines, plus diamonds, stars, regular polygons, arrows, chevrons, trapezoids and shields. Choose **Adjust Shape / Pattern** on a placed shape to set exact dimensions, colours, transparent fills and outlines in a live preview. **Checkerboard** and **Racing stripes** create editable groups. Checkerboards grow by rows and columns of a chosen square size. Stripe count ranges from **1 to 12**, with individual widths, equal spacing in millimetres and two alternating colours. Adding stripes or spacing grows the pattern without thinning the stripes; existing double stripes can be upgraded through **Stripe Count & Spacing**. **Racing numbers** is at the foot of the same flyout. New polygon shapes require a version of Decals that supports them.

Select one or more canvas items and choose **Save Decal to Library**; multiple items become one reusable grouped decal after you name and save it. The editor's Library tab offers a grid/list switch and pages through the collection; the ⋯ on a decal opens its details on the Decal Library page.

The editor is one screen (redesigned in November 2026):

- **Top bar:** the sheet's name (click to rename) with its saved state and paper. The arrow next to it saves to Sheets, starts a **New sheet** (the outgoing work is saved first) or opens a saved one. **Export PDF** sits on the right and opens the Print step of **Print & share**; its arrow lists Cut out, the test print, **Share this sheet…** and Check the sheet. **Ctrl+K** finds any tool, decal on the sheet or setting.
- **Tools** down the left edge: Select, Image, Text, Number, Shape, Path, Merge, Slice and Arrange, with Snap at the bottom. Single keys pick them: V, I, T, N, S, P and M.
- **Left panel:** the decal **Library**, the **Layers** of the current page (top first, each with a thumbnail and a lock) and the **Pages**.
- **Right panel:** **Decal** shows the selection's size and place, colour, ink and cut line, and its tools; **Layout** aligns, spaces, repeats, moves between pages and auto-arranges; **Sheet & paper** holds the paper size, orientation, model scale, margins, white ink and cut lines.
- **Above the selection** a small bar shows its size with Duplicate, Other side, Repeat, Arrange…, Group and Delete.
- **Fit check:** the car in the corner of the sheet shows the selection at its printed size; hide it with its arrow, or open the **Car** page for the whole livery.

### Draw paths, merge shapes and cut holes

Choose **Path** in the tools to draw freehand strokes or place precise points on the main sheet canvas. Its drawing modes, colours, line width and point controls appear in the right-hand panel. Drag when placing a point to create a curve, close the path to make a filled shape, and adjust individual points and handles afterwards. The editor includes smooth/corner points, point insertion and deletion, line width, fill colours, zoom, panning and drawing undo. Select a saved path and choose **Edit Points & Curves** to continue editing.

Choose **Merge** in the tools, then select **2–20 filled native shapes or closed paths** on the canvas. Set the operation in the right-hand panel: merge, cut from a chosen base, keep only the overlap or exclude overlapping areas. The result previews on the actual sheet; click **Apply** to keep it. Groups of supported shapes work too. Results retain Bézier curves and transparent holes, stay editable when shared, and remain vector in PDF output. You can keep the originals or replace them; Undo restores the selection. These operations use filled areas, omit outlines and take the base shape’s colour, opacity and ink treatment. For a group, the first child supplies the fill colour. Imported SVGs, images and text are not supported by the shape operations.

Files containing these editable paths need a Decals version with path support.

### Settings, Help and fonts

The gear in the top bar opens the **Settings** page (redesigned in November 2026), with three tabs:

- **Settings:** cards for the look (dark or light), what Decals opens on, updates, your workspace folder and storage, backups (when you last made one, with a reminder after two weeks) and getting a sheet back.
- **Help:** every topic as a chip with short three-step how-tos, each with **Show me**, which takes you to the place it describes; a search that answers straight away; and the full topic one click away. The question mark in the top bar opens it.
- **Fonts:** type your own text and see it in every font. *In this sheet* lists the embedded fonts with how many texts use them, and removes ones nothing uses any more; *On this computer* filters bold, condensed or script fonts and uses one for the selected text. **Add a font file…** embeds a .ttf or .otf.

### Questions, progress and notices

The small windows were redesigned in November 2026 as one family:

- **Before something big**, such as deleting a sheet or restoring a backup, a card shows what *will happen* next to what *stays safe*, with buttons named after the action (*Keep it* / *Delete sheet*). Esc always changes nothing.
- **Long jobs** such as a complete backup list their steps as they go, without a made-up percentage.
- **When something goes wrong**, the card starts with *Your work is safe* and what Decals already did, then what you can do, with *Copy details* for support.
- **Notices** stack above the status bar. Changes you can take back, such as deleting decals, recolouring or repeating, have an **Undo** button right there; a deleted sheet offers **Recover…**.

### Keep a library and share editable designs

Explicitly **Save decal to library** to keep a reusable design with a name and tags. **Decal Library** is a page of its own (redesigned in November 2026):

- **Shelves:** All decals, **Favourites**, **Recently used**, one shelf per tag (with counts), and vector, image and group decals. Drag cards onto a tag shelf to tag them.
- **Cards or True size:** cards show each decal with its size at the open sheet's scale and its tags; True size lays the collection out at its printed size, as it comes off the printer.
- **Details:** click a decal to rename it, edit its tags and creator (saved as you type), see its size at 1:24, 1:32 and 1:43 and next to your car, and which saved sheets hold a copy. **Add to sheet** places it and returns to the editor.
- **Several at once:** **Select** (or Ctrl-click) picks decals to tag, add, export as a pack or delete together.

Search covers names, tags and creators; the order you choose is remembered. Editing a sheet copy does not change its library master. Libraries load in pages, with previews fetched as you scroll; opening the app and autosaving no longer load or resend your whole decal collection. Search covers the entire library, and selections stay checked across pages.

| Format | Use it for |
| --- | --- |
| **PDF** | Finished sheets for printing and viewing without Decals. |
| **SVG** | Individual decal artwork; embedded bitmap portions remain raster. |
| **`.sfsheet`** | Editable sheets containing artwork, fonts, sizes and car-reference settings. |
| **`.sfdecal`** | Packs of saved decals that another Decals user can import. |
| **`.sfbackup`** | The current workspace, library, custom fonts and preferences (legacy format). |
| **`.sfdbbackup`** | A complete SQLite backup: all saved sheets, history, decals, artwork and settings. |

The library supports **10,000 decals**, and a sharing pack can contain up to **500**. Send the files yourself; sharing works without an online account. Editable A5 and Photo sheets need Decals 0.2.13 or newer. PDFs can be viewed independently of the app. Only redistribute artwork and fonts you have permission to share.

**Share & back up**, the last step of Print & share, groups sending (this sheet or more sheets, decals, a printable PDF), bringing in (a shared sheet, shared decals, artwork) and the complete backup. Drop an .sfsheet or .sfdecal file on it to open it. Multi-sheet collection files require a Decals version with collection support; older single-sheet files remain importable. Up to 100 saved sheets can travel in one collection.

Sharing is currently file-based. Online galleries and direct Livery integration are not included.

### Save, share and recover complete sheets

The current workspace saves automatically. **Save to Sheets / Ctrl+S** (the arrow next to the sheet name) keeps a copy among your sheets.

Decals opens on the **Workshop** (redesigned in November 2026; Settings → When Decals opens can start in the editor instead). On the very first start it is a welcome page with ways to begin. Afterwards it shows:

- **Continue where you left off:** the open sheet with its pages, facts, Versions and Export PDF.
- **Start something new:** a blank sheet on the paper you pick, from an image, from a shared `.sfsheet` file, or the example sheet.
- **Your sheets:** every saved sheet with its thumbnail, filters for scale and pinned sheets, search and an order that is remembered. Click a sheet for **Open**, **Rename**, **Duplicate**, **Share…**, **Pin** and **Delete**, with its **History** of earlier saves.
- **Recover a sheet…:** deleted sheets and the automatic snapshots (up to three earlier states, at least ten minutes apart), each opened as a separate copy.

Shift- or Ctrl-click several sheets and choose **Share selected…** to share an editable `.sfsheet` file. Each saved sheet keeps its own paper size, scale, artwork, imported fonts and pages. Use **Choose pages…** to share only part of a saved sheet. **Import Sheet(s)** lets you select which sheets and pages to add as independent copies; your current work stays open.

Earlier saved versions, deleted sheets and recent workspace backups can be previewed and recovered as separate sheet copies. Opening another project or starting a new sheet preserves the outgoing project first.

Your files live in **Documents/SlotForge Decals**, separate from the installed application. **Settings → Your workspace → Open the folder** shows the actual location, including redirected Documents folders. Updating the app does not replace that folder.

Sheets, decals, fonts and history now live in **`decals.sqlite`**. Repeated artwork is stored once and reused across saved sheets and versions. On first launch, Decals checks and migrates existing workspace, sheet and history files; the original files stay unchanged as recovery copies.

Use **Settings → Backups → Back up now** (or **Print & share → Share & back up**) to save a verified `.sfdbbackup` containing the whole database; the card shows when you last did, and can remind you after two weeks. **Restore…** keeps a recovery copy before replacing the workspace. The older `.sfbackup` option supports the current sheet and up to 1,000 decals, within its file-size and font limits; it does not contain every saved sheet. Use a complete backup for larger libraries. The on-demand library upgrade keeps a verified pre-upgrade database backup; older app versions cannot open the upgraded database. Keep an independent backup of valuable artwork.

For step-by-step instructions, see the [user guide](docs/USER-GUIDE.md). The [testing notes](docs/TESTING.md) describe what has been checked and the remaining practical limits.

## How to install

Open the **[latest GitHub release](https://github.com/theDutchmanJames/SlotForgeDecals/releases/latest)** and expand **Assets**. Choose the packaged app for your computer; **you do not need Node.js, Git or programming tools**. Source-code downloads are for developers rebuilding the app.

Every platform has an **installer** and a **portable** version. Installers add Decals to your applications menu; portable versions run without installing. Both use the same library in **Documents/SlotForge Decals**, so you can switch between them.

| Your computer | Installer | Portable |
| --- | --- | --- |
| **Windows · Intel/AMD 64-bit** | `SlotForgeDecals-…-Setup-x64.exe` | `SlotForgeDecals-…-Portable-x64.exe` |
| **Mac · Apple Silicon (M1 or newer)** | `SlotForgeDecals-…-mac-arm64.dmg` | `SlotForgeDecals-…-mac-arm64.zip` |
| **Mac · Intel** | `SlotForgeDecals-…-mac-x64.dmg` | `SlotForgeDecals-…-mac-x64.zip` |
| **Linux · Intel/AMD 64-bit** | `SlotForgeDecals-…-linux-amd64.deb` | `SlotForgeDecals-…-linux-x86_64.AppImage` |
| **Linux · ARM64** | `SlotForgeDecals-…-linux-arm64.deb` | `SlotForgeDecals-…-linux-arm64.AppImage` |

Apple Silicon downloads are added after their separate build passes.

### Windows

**Installer:** run the `-Setup-x64.exe` and follow the steps. You can choose the installation folder; Decals installs for your user account only, without administrator rights, and adds Start menu and desktop shortcuts. Remove it via **Settings → Apps → Installed apps**. Uninstalling never deletes your sheets and decals in Documents.

**Portable:** save the `-Portable-x64.exe` in a folder you want to keep, then double-click it. It extracts its runtime automatically each time it starts; nothing is installed.

Windows releases are unsigned and may show an unknown-publisher warning. Smart App Control can block unsigned downloads entirely; it has no per-app exception. Check that the download came from this repository. Trusted Windows signing is not available in this release.

### macOS

Requires **macOS 15 or newer**. Open the `.dmg`, drag **SlotForge Decals** into **Applications**, then launch it from there. You can eject the disk image afterwards. ZIP downloads are also available.

For the portable version, unzip the `.zip` and open **SlotForge Decals** from wherever you keep it.

Choose the Intel (`mac-x64`) or Apple Silicon (`mac-arm64`) download for your Mac. Apple Silicon builds run separately and are added to the same release after their tests pass; if those files are not listed yet, that native download is not ready. **Apple menu → About This Mac** shows your Mac’s processor. Mac releases are ad-hoc signed, not Apple-notarized. If macOS blocks the app, check its origin and use the per-app approval in **System Settings → Privacy & Security**, if offered.

### Linux

Open the `.deb` with your software installer, install it, and launch Decals from the applications menu.

For an AppImage, save it in a permanent folder, allow it to run under **Properties → Permissions**, then double-click it. Some distributions need FUSE compatibility support; the DEB is an alternative on compatible Debian-based systems.

Packages are built on **Ubuntu 24.04** for compatible modern distributions. Run as your normal user with the sandbox enabled. Older distributions may require a source build on that system.

### Your first sheet

Start with the example sheet or a blank page. Choose your paper size, import artwork, set its printed dimensions, and add any text or shapes. Check the fit on the car, arrange the page, save the sheet, then print a sizing proof before using decal paper.

### Updating and building from source

Back up your work, close Decals, then run the newer installer (it replaces the installed version) or replace the portable file. Your workspace remains separate from the app. About 5 seconds after starting, installed and portable copies ask GitHub once whether a newer release has been published. If so, a window shows what is new, with **Download**, which saves the file for your copy in Downloads and checks it, and **Skip this version**. Decals never opens or installs what it downloads; turn the check off or run it by hand in **Settings → Updates**. See the [release notes](RELEASE_NOTES.md) for changes.

Developers can follow the [build instructions](docs/BUILDING.md) for local setup and native packaging. Official Windows, macOS and Linux packages are built and tested by GitHub Actions before publication.

## Reporting Problems

Found a bug or an import that does not behave as expected? Check the [existing issues](https://github.com/theDutchmanJames/SlotForgeDecals/issues), then [open a new issue](https://github.com/theDutchmanJames/SlotForgeDecals/issues/new) if it has not already been reported.

Please include:

- Your Decals version from **Help**, operating system and the download you installed.
- The steps to reproduce the problem, what you expected and what happened instead.
- The exact error message and a screenshot, when useful.
- For import problems, the file type and a small example file you are allowed to share.
- For printing problems, the sheet size, orientation, PDF viewer, printer settings and measured output size.

Remove personal information and private artwork from attachments. A minimal example is more useful than your entire workspace. Back up your files before trying recovery steps.

Feature requests are welcome through the same issue tracker. Describe what you are trying to achieve and how it would help your decal-making workflow.

## License and Copyright

Copyright © 2026 **theDutchmanJames and contributors**.

SlotForge Decals is free and open source under the **[GNU Affero General Public License, version 3 or later](LICENSE)**. Commercial redistribution is permitted subject to the licence's requirements. See [NOTICE](NOTICE) for the application's copyright and source information.

Your own original decals remain yours. Third-party artwork and fonts retain their respective rights and licences.

The app includes third-party components, including Ghostscript and MuPDF. Releases provide corresponding application and converter sources alongside the native downloads. Retain the applicable licences and provide corresponding sources when redistributing, as required by those licences. See [third-party notices](THIRD-PARTY-NOTICES.txt) and [asset notes](docs/ASSETS.md).

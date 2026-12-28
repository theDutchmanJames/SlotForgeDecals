// The Help articles (help.ts), grouped like Decals: getting started, bringing artwork in, making it,
// the Decal tab, laying out the sheet, the car, the library, printing and cutting, and settings.
// Each article: id, title, note (the "In plain words" line), words (extra search words), related
// (ids), tool and toolLabel (its Open button; app.ts openHelpTool), body (HTML).
var HELP_GROUPS: HelpGroup[] = [
  {
    id: 'start',
    title: 'Getting started',
    words: 'Your first sheet, the editor, finding things, saving',
    topics: [
      {
        id: 'first-sheet',
        title: 'Your first decal sheet',
        note: 'Bring in or make your artwork, set its size in millimetres, check it on the car, arrange the sheet, print a test on plain paper, then print on decal paper.',
        words: 'start begin tutorial guide quick steps how new first beginner workflow',
        related: ['workshop', 'import', 'car-page', 'auto-arrange', 'test-print', 'decal-paper'],
        tool: 'projects',
        toolLabel: 'Open the Workshop',
        body: `<ol class="help-howto">
          <li>In the <b>Workshop</b>, start a <b>blank sheet</b> on the paper you will print on (or from an image, a shared file or the example).</li>
          <li>Bring your artwork in: <b>Artwork</b> on the tool rail, or drop a logo on the sheet. Or make it: <b>Text</b>, <b>Number</b> and <b>Shape</b> on the tool rail.</li>
          <li>Set each decal's <b>printed size</b> in millimetres under <b>Size</b> in the <b>Decal</b> tab on the right.</li>
          <li>Open the <b>Car</b> page and drag each decal onto the car, to see it at its real size on your model.</li>
          <li>Lay the sheet out with the <b>Layout</b> tab: align, repeat, or let <b>Auto-arrange</b> pack it.</li>
          <li>In <b>Print &amp; share</b>, fix what <b>Check the sheet</b> finds, print a <b>Test print</b> on plain paper at 100 % and measure the bar.</li>
          <li>Then <b>Print on decal paper</b>: choose clear or white paper and white ink, and save the PDF for your printer.</li>
        </ol>
        <p class="help-tip"><b>Tip:</b> everything is saved as you work. Click the save line under the sheet’s name (or press <b>Ctrl+S</b>) to keep a version with a name.</p>`
      },
      {
        id: 'workshop',
        title: 'The Workshop: your sheets',
        note: 'Where Decals opens: carry on with the open sheet, start a new one, or pick one of your saved sheets.',
        words:
          'home start page sheets list open duplicate rename delete pin history versions new blank example',
        related: ['first-sheet', 'saving', 'share-sheets', 'recover'],
        tool: 'projects',
        toolLabel: 'Open the Workshop',
        body: `<p><b>Workshop</b> in the top bar holds every saved sheet. Continue the open sheet, or start a new one: blank on the paper you pick, from an image, from a shared file or from the example.</p>
        <p>Click a sheet to see it large, with <b>Open</b>, <b>Rename</b>, <b>Duplicate</b>, <b>Share…</b>, <b>Pin</b> and <b>Delete</b>, and its <b>History</b>: every earlier save opens as a separate copy. Shift- or Ctrl-click several sheets to share them as one file.</p>
        <p>Deleted sheets can be brought back with <b>Recover a sheet…</b>. <b>Settings → When Decals opens</b> can start straight in the editor instead.</p>`
      },
      {
        id: 'editor',
        title: 'The editor',
        note: 'The sheet in the middle, the tools down the left, your library, layers and pages on the left, and the selected decal and the sheet’s settings on the right.',
        words:
          'top bar tool rail left panel right panel tabs layers pages library status bar context bar fit check',
        related: ['find', 'selecting', 'layers', 'decal-tab', 'shortcuts'],
        body: `<h4>The top bar</h4><p>The sheet’s name with its saved state and paper; click the save line for its versions; the arrow next to the name renames it, starts a new sheet or opens another one. Then the pages (Workshop, Editor, Car, Decal Library, Print &amp; share), Find, undo and redo, the theme, Settings and Help. <b>Export PDF</b> is on the right; its arrow lists the cutter file, the test print, sharing the sheet and the print notes.</p>
        <h4>Down the left</h4><p>The tools for making artwork: Select, Artwork, Text, Number, Shape, Path and Merge.</p><h4>Under the sheet</h4><p>The pages, then <b>Snap</b>, which rounds moves to whole millimetres, and <b>Guides</b>, which lines decals up with each other, next to the zoom.</p>
        <p>The left panel has three tabs: your decal <b>Library</b>, the <b>Layers</b> of this page and the <b>Pages</b>.</p>
        <h4>On the right</h4><p><b>Decal</b> for the selected decal’s settings (Look, Size and Print), <b>Layout</b> for aligning, repeating and arranging, and <b>Sheet &amp; paper</b> for paper size, scale, margins, white ink and cut lines.</p>
        <p>Select decals and the bar above them holds everything you can do with them: Duplicate, Mirrored copy, Repeat, Align, Warp, Recolour and more behind “…”. The <b>Fit check</b> at the foot of the right panel shows the selection on the car.</p>`
      },
      {
        id: 'find',
        title: 'Find any tool (Ctrl+K)',
        note: 'Press Ctrl+K and type what you want, such as “stripe” or “white ink”; Enter uses it.',
        words: 'search command palette finder ctrl k keyboard',
        related: ['shortcuts', 'editor'],
        tool: 'finder',
        toolLabel: 'Open Find',
        body: `<p><b>Ctrl+K</b> (or the magnifier in the top bar) finds any tool, any decal on the sheet and any setting by name. Type a few letters, move with the arrow keys and press <b>Enter</b>. A decal you pick is selected and shown.</p>`
      },
      {
        id: 'saving',
        title: 'Saving, undo and getting work back',
        note: 'Decals saves every change as you work. Keep a version with a name to come back to it; Ctrl+Z undoes up to 200 steps.',
        words: 'save autosave ctrl s undo redo history versions notices recover safe',
        related: ['workshop', 'recover', 'backups'],
        body: `<p>Every change is saved locally and automatically, in <b>Documents/SlotForge Decals</b>; the save line under the sheet’s name says when. There is no Save button.</p>
        <p>Click the save line (or press <b>Ctrl+S</b>) for the sheet’s <b>versions</b>: give this moment a name, such as “Before the new sponsor”, and <b>Keep</b> it. Opening another sheet keeps one too. <b>All versions</b> shows them in the Workshop, where <b>Open a copy</b> brings an earlier one back without changing the sheet.</p>
        <p><b>Ctrl+Z</b> and <b>Ctrl+Y</b> undo and redo up to 200 steps. Notices above the status bar, after deleting, recolouring or repeating, have an <b>Undo</b> button too.</p>
        <p>Questions before something big show what will happen and what stays safe; Esc changes nothing. If something goes wrong, the window first says that your work is safe, then what you can do.</p>`
      },
      {
        id: 'shortcuts',
        title: 'Keyboard shortcuts',
        note: 'The keys that save the most time: Ctrl+K to find, Ctrl+D to duplicate, arrows to nudge, Z for the loupe, F1 for help.',
        words: 'keys keyboard hotkeys shortcut ctrl',
        related: ['find', 'loupe', 'selecting'],
        body: `<dl class="help-keys"><dt>F1</dt><dd>Help for what you are doing; F1 again closes it</dd><dt>Ctrl+C / Ctrl+X / Ctrl+V</dt><dd>Copy, cut and paste decals (also between sheets); paste images, screenshots or SVG code</dd><dt>Ctrl+D</dt><dd>Duplicate</dd><dt>Ctrl+G</dt><dd>Group</dd><dt>Ctrl+A</dt><dd>Select everything on the page</dd><dt>Delete</dt><dd>Remove the selection</dd><dt>Arrow keys</dt><dd>Move 1 mm · with Shift 0.1 mm</dd><dt>Ctrl+Z / Ctrl+Y</dt><dd>Undo and redo, up to 200 steps (Ctrl+Shift+Z also redoes)</dd><dt>Ctrl+S</dt><dd>Keep a version of the sheet</dd><dt>Ctrl+K</dt><dd>Find a tool, decal or setting</dd><dt>Ctrl+P</dt><dd>Export PDF</dd><dt>V · I · T · N · S · P · M</dt><dd>Select, Artwork, Text, Number, Shape, Path, Merge</dd><dt>Enter · Esc</dt><dd>While placing new artwork: add it in free space · stop</dd><dt>Ctrl+mousewheel</dt><dd>Zoom the sheet</dd><dt>Z</dt><dd>The loupe on or off; Alt+mousewheel changes its magnification</dd><dt>Alt-drag</dt><dd>Move without snapping or smart guides</dd><dt>Escape</dt><dd>Clear the selection, cancel a drag or close the Help drawer</dd></dl><p class="help-muted">On a Mac, use Cmd instead of Ctrl.</p>`
      }
    ]
  },
  {
    id: 'artwork',
    title: 'Bring artwork in',
    words: 'Import, clean up, trace and split logos',
    topics: [
      {
        id: 'import',
        title: 'Add artwork: a logo or picture',
        note: 'Artwork on the tool rail, a file dropped on the sheet, or Ctrl+V: every import opens the import bay, where only the last step, the size, is needed.',
        words: 'import image png jpg jpeg webp svg eps pdf drop paste open file logo picture bay',
        related: ['clean-up', 'trace', 'split-parts', 'size'],
        tool: 'import',
        toolLabel: 'Add artwork',
        body: `<p>Import PNG, JPEG, WebP, SVG, EPS or PDF artwork with <b>Artwork</b> on the tool rail, by dropping a file on the sheet, or by pasting (Ctrl+V) a copied image, screenshot or SVG code.</p>
        <p>Every import opens the <b>import bay</b>, with its steps down the left; every step but the last is optional:</p>
        <ul class="help-list"><li><b>Choose pages</b> shows each page of a PDF or EPS: each chosen page becomes its own decal, cropped to its artwork unless you keep the whole page.</li>
        <li><b>Clean up</b> (pictures) crops and makes the background see-through.</li>
        <li><b>Image or vector</b> keeps the picture or traces it into sharp vector shapes.</li>
        <li><b>Size &amp; place</b> shows the decal on your car while you set its millimetres, with quick sizes such as Door number or Bonnet, the file’s own size, a size from another scale, and one, two (both sides) or four copies.</li></ul>
        <p>New artwork goes into free space on the page.</p>`
      },
      {
        id: 'clean-up',
        title: 'Crop and remove a background',
        note: 'Drag on the picture to crop it, and click its background to make it see-through. The original picture is kept.',
        words: 'crop background remove transparent white backdrop cut out clean prepare',
        related: ['import', 'trace', 'mirror-parts'],
        tool: 'prepare-image',
        toolLabel: 'Crop the selected picture',
        body: `<p>In the import bay’s <b>Clean up</b> step, or later with <b>Crop &amp; background</b> in the bar above the picture:</p>
        <ol class="help-howto"><li>Drag on the picture to crop it.</li><li>Choose <b>Pick background</b> and click it, or accept the plain background Decals found.</li><li>Drag the line under the picture to compare it with the original, then apply it to the decal or add a copy.</li></ol>
        <p>The edge of the artwork is cleaned too, so no rim in the background's colour is left. <b>Restore original image</b> brings the untouched picture back.</p>`
      },
      {
        id: 'trace',
        title: 'Trace a picture into vector',
        note: 'Turns a picture into sharp vector shapes that print crisp at any size and can be recoloured.',
        words: 'trace vector vectorize vectorise sharp crisp logo detail colours restore image svg export',
        related: ['clean-up', 'vector-edit', 'recolour'],
        tool: 'trace',
        toolLabel: 'Trace the selected picture',
        body: `<p>In the import bay’s <b>Image or vector</b> step, or later with <b>Trace to vector</b> under “…” in the bar above the picture. Choose <b>Logo</b> for flat colours or <b>Fine detail</b>, then replace traced colours or click unwanted shapes away.</p>
        <p>The original picture is kept: <b>Refine traced vector</b> traces it again with other settings, <b>Restore image</b> goes back to it, and <b>Export SVG</b> saves the traced shapes.</p>`
      },
      {
        id: 'vector-edit',
        title: 'Remove shapes from a vector logo',
        note: 'Edit Vector Artwork takes unwanted shapes, such as a white background, out of an imported logo. The original stays to restore.',
        words: 'edit vector shapes remove background svg delete shape artwork',
        related: ['trace', 'split-parts', 'recolour'],
        tool: 'edit-vector',
        toolLabel: 'Edit the selected logo',
        body: `<p>Select an imported vector logo and choose <b>Edit vector</b> in the bar above it. Click the shapes you do not want, or pick them in the list. Apply to keep the change; the original is kept for restoring.</p>
        <p class="help-muted">SVG filters and outside resources need preparing in another editor first.</p>`
      },
      {
        id: 'split-parts',
        title: 'Logos in parts, and the Layers tab',
        note: 'Vector files arrive split into their parts, so a logo’s lettering, badge and background are layers of their own.',
        words: 'split parts layers group fold hide part svg pdf eps separate shapes import',
        related: ['layers', 'groups', 'import'],
        body: `<p>SVG, PDF and EPS logos are split into their parts when imported. In the <b>Layers</b> tab, a group’s arrow folds it open to show its parts, the top one first.</p>
        <p>Untick <b>Split into parts</b> in the import bay to keep a file whole. A file also stays whole when splitting could change how it looks, and the import bay says why: one piece, more than 20 pieces, pieces that share shapes or blend into each other, and traced pictures.</p>`
      }
    ]
  },
  {
    id: 'make',
    title: 'Make artwork',
    words: 'Text, numbers, shapes, paths and fonts',
    topics: [
      {
        id: 'text',
        title: 'Text',
        note: 'Text on the tool rail: pick a style, click the sheet and type. Double-click text to type in it again.',
        words: 'text lettering type word sponsor name bend arch curve spacing bold italic',
        related: ['fonts', 'fades', 'outlines', 'styles'],
        tool: 'make:text',
        toolLabel: 'Add text',
        body: `<ol class="help-howto"><li>Click <b>Text</b> on the tool rail and pick a style: plain, bold, sponsor, outlined, arched or number lettering.</li><li>Click the sheet where it goes, drag to draw it at the size you want, or press Enter to add it in free space.</li><li>Type straight on the sheet. The bar above it has the font, bold, italic, bend, letter spacing and colour. Enter or Done finishes.</li></ol>
        <p>Double-click text on the sheet to type in it again. In the Decal tab, <b>Text bend</b> arches it up (positive) or down (negative); the letter size stays.</p>`
      },
      {
        id: 'numbers',
        title: 'Racing numbers',
        note: 'Number on the tool rail makes roundels, ovals and plates, one or a pair for each number, or a whole field at once.',
        words: 'number roundel oval plate racing numbers field 1-30 pair both sides',
        related: ['text', 'outlines', 'repeat'],
        tool: 'make:number',
        toolLabel: 'Add numbers',
        body: `<p><b>Number</b> on the tool rail makes roundels, ovals and plates, one decal or a pair for each number.</p>
        <p>Fill in <b>More numbers</b> (for example <code>1-30, 44, 51</code>) for every car in the field at once: <b>Place on the sheet</b> lays them in rows from where you click, <b>Add in free space</b> fills free space and adds pages as needed.</p>`
      },
      {
        id: 'shapes',
        title: 'Shapes, stripes and patterns',
        note: 'Shape on the tool rail: rectangles, circles, stars, arrows, chevrons, shields, checkerboards and racing stripes.',
        words:
          'shape rectangle circle triangle line stripe diamond star polygon arrow chevron trapezoid shield checkerboard pattern',
        related: ['fades', 'outlines', 'paths', 'warp'],
        tool: 'make:shape',
        toolLabel: 'Add a shape',
        body: `<p>The <b>Shape</b> flyout has rectangles, circles, triangles, lines and double stripes, plus diamonds, stars, polygons, arrows, chevrons, trapezoids, shields, checkerboards and 1–12 racing stripes. Pick one, then click or drag on the sheet (Shift keeps proportions); a label shows the millimetres.</p>
        <p><b>Adjust shape</b> (or <b>Stripes</b>) in the bar above a placed shape changes it or pattern, such as the number of points of a star or each stripe’s width.</p>`
      },
      {
        id: 'paths',
        title: 'Draw your own shape (Path)',
        note: 'The Path tool draws lines and closed shapes point by point; drag while placing a point to curve it.',
        words: 'path pen bezier curve draw line points handles freehand closed shape',
        related: ['merge', 'shapes', 'outlines'],
        tool: 'draw-path',
        toolLabel: 'Draw a path',
        body: `<ol class="help-howto"><li>Choose <b>Path</b> on the tool rail (P).</li><li>Click to place points; drag while placing one to curve it. Click the first point to close the shape.</li><li>Press Enter to finish, Esc to cancel.</li></ol>
        <p>Afterwards, <b>Edit Points &amp; Curves</b> moves points and handles (Shift mirrors the opposite handle), smooths or sharpens a point, and inserts or deletes points.</p>`
      },
      {
        id: 'merge',
        title: 'Merge and cut shapes',
        note: 'Combine filled shapes into one: unite them, cut one out of another, keep their overlap or everything but it.',
        words: 'merge cut combine union subtract intersect exclude boolean shapes hole',
        related: ['paths', 'shapes'],
        tool: 'combine-shapes',
        toolLabel: 'Merge shapes',
        body: `<p>Select two or more filled shapes or closed paths, then choose <b>Merge</b> on the tool rail (M): <b>union</b>, <b>cut</b>, <b>intersection</b> or <b>excluded overlap</b>. The result is an editable path. To merge or cut text and logos, turn them into shapes first.</p>`
      },
      {
        id: 'to-shapes',
        title: 'Turn text and logos into shapes',
        note: 'Makes a text or a flat-coloured logo into shapes in the same place, to edit point by point, or to merge and cut.',
        words: 'convert outline curves text logo vector path shapes letters expand cut out number',
        related: ['merge', 'paths', 'text'],
        tool: 'to-shapes',
        toolLabel: 'Turn the selected decal into shapes',
        body: `<ol class="help-howto"><li>Select a text or a logo.</li><li>Choose <b>Turn into shapes</b> under “…” in the bar above it.</li><li>One colour becomes one path: <b>Edit points</b> changes it. More colours become a group with a path for each.</li></ol>
        <p>Then <b>Merge</b> (M) works on it, for example to cut a number out of a plate. The words of a text can no longer be typed afterwards; Ctrl+Z brings the text back. Pictures need <b>Trace to vector</b>, and a fade has to be removed first.</p>`
      },
      {
        id: 'fonts',
        title: 'Fonts',
        note: 'Use any font on this computer or import a font file; the fonts you use are embedded in the sheet, so it prints the same anywhere.',
        words: 'font typeface installed import ttf otf woff embed',
        related: ['text', 'styles'],
        tool: 'sp:fonts',
        toolLabel: 'Open Fonts',
        body: `<p><b>Installed font…</b> under Look in the Decal tab opens the <b>Fonts</b> tab of Settings, with your text shown in every font on this computer: click one to use it. <b>Import font</b> adds a font file. Fonts a sheet uses are embedded in it; the Fonts tab lists them and removes the ones nothing uses any more.</p>`
      }
    ]
  },
  {
    id: 'decal',
    title: 'The Decal tab',
    words: 'Size, colours, fades, outlines, styles, warp and mirroring',
    topics: [
      {
        id: 'decal-tab',
        title: 'The Decal tab',
        note: 'The selected decal’s settings in three short tabs: Look, Size and Print. What you do with it is in the bar above it.',
        words: 'inspector right panel properties selected decal',
        related: ['size', 'fades', 'outlines', 'styles', 'ink-and-cut'],
        body: `<p>Select a decal and the <b>Decal</b> tab shows its name and kind, then three tabs. It remembers the one you used last.</p><ul><li><b>Look</b>: the text and typeface (for text), <b>Colour</b> with fades and outlines, the colours inside a logo, and <b>Styles</b>.</li><li><b>Size</b>: width and height in millimetres, place and rotation.</li><li><b>Print</b>: the ink, the cut line and <b>Keep readable when mirrored</b>.</li></ul><p>With several decals selected it shows their colours and styles. Everything you <i>do</i> with decals, such as Mirrored copy, Warp or Lock, is in the bar above them.</p>`
      },
      {
        id: 'action-bar',
        title: 'The bar above a decal',
        note: 'Everything you can do with the selected decals, in one place: the common actions as words, the rest behind “…”.',
        words:
          'bar toolbar context actions duplicate mirrored copy repeat align warp recolour more lock group delete',
        related: ['decal-tab', 'mirror', 'warp', 'lock'],
        body: `<p>Select decals and a bar appears just above them. It shows their size, then what you can do with them:</p><ul><li>The decal’s own edit, such as <b>Edit vector</b>, <b>Edit points</b>, <b>Adjust shape</b> or <b>Crop &amp; background</b>.</li><li><b>Duplicate</b>, <b>Mirrored copy</b>, <b>Repeat</b>, <b>Align</b>, <b>Warp</b> and <b>Recolour</b>. With several decals: <b>Group</b>.</li><li><b>“…”</b>: tracing, outlines, readable parts, <b>Save to library</b>, <b>Move to page…</b>, <b>Bring forward</b>, <b>Send back</b> and <b>Lock</b>.</li><li>The bin deletes them; Ctrl+Z brings them back.</li></ul><p>In a narrow window the bar shows only the icons; point at one to see its name.</p>`
      },
      {
        id: 'size',
        title: 'Size and place',
        note: 'Width and height are the printed size in millimetres. The link between them keeps proportions.',
        words: 'size width height millimetres mm scale resize rotate position x y aspect proportions',
        related: ['car-page', 'scale', 'selecting'],
        body: `<p>In <b>Size &amp; place</b>, type the width or height in millimetres (the link keeps proportions), the position and the rotation. On the sheet, drag the corner handle of a selected decal.</p>
        <p>The <b>Fit check</b> and the <b>Car</b> page show the decal on your car at that size. <b>Model scale</b> under Sheet &amp; paper changes the scale of the sheet or of selected artwork.</p>`
      },
      {
        id: 'fades',
        title: 'Colours and fades',
        note: 'A drawn shape or text can be one colour, fade into a second colour in any direction, or fade out from the middle.',
        words: 'colour color fill fade gradient radial transparent opacity eyedropper swatch',
        related: ['outlines', 'styles', 'recolour'],
        body: `<p>Under <b>Colour</b> in the Decal tab, choose the fill colour, or <b>Transparent fill</b>. Every colour field has an <b>eyedropper</b> (pick any colour on screen, the car photo too) and swatches of your recent colours and the colours on the sheet.</p>
        <h4>Fades</h4><p><b>Fade</b> runs the fill into <b>Fade to</b> in any direction (0° is left to right, 90° top to bottom); <b>Radial</b> fades out from the middle. The slider sets where the two colours meet, and <b>Fade into nothing</b> fades it out. White ink under a fade stays solid.</p>
        <p><b>Opacity</b> makes a whole decal see-through.</p>`
      },
      {
        id: 'outlines',
        title: 'Outlines',
        note: 'Drawn shapes and text get an outline and a second outline around it; imported artwork gets a silhouette outline.',
        words: 'outline stroke border second double outline silhouette contour edge',
        related: ['fades', 'numbers', 'styles'],
        tool: 'artwork-outline',
        toolLabel: 'Outline the selected artwork',
        body: `<p><b>Outline (mm)</b> and its colour, under Colour, edge a drawn shape or text. <b>Second outline</b> adds another one around it in its own colour, as on racing numbers: white, then black. Both stay inside the decal’s size and grow with it.</p>
        <p>For imported artwork, <b>Add silhouette outline</b> draws a vector border around its visible outline, at the width and colour you choose; your artwork stays as it was, and <b>Remove outline</b> takes the border off again.</p>`
      },
      {
        id: 'styles',
        title: 'Styles: the same look in one click',
        note: 'Save a shape’s or text’s look (colours, fade, outlines, typeface) as a style, then give other decals that look with one click.',
        words: 'style preset look sponsor set same consistent save apply',
        related: ['fades', 'outlines', 'fonts'],
        body: `<ol class="help-howto"><li>Select a shape or text that looks right.</li><li>Under <b>Styles</b>, choose <b>Save this look as a style</b> and name it.</li><li>Select other decals and click the style.</li></ol>
        <p>A style keeps the colours, fade, outline, second outline and opacity, and for text its typeface, bold, italic and spacing. Groups pass it to their shapes and text; pictures and logos keep their own look. Ctrl+Z undoes it. Styles are there on every sheet; the × deletes one.</p>`
      },
      {
        id: 'recolour',
        title: 'Recolour',
        note: 'Lists every colour in the selected decals, logos included, and swaps the ones you change: handy for team variants.',
        words: 'recolour recolor colours swap replace team variant palette logo svg',
        related: ['fades', 'styles', 'trace'],
        tool: 'recolour',
        toolLabel: 'Recolour the selection',
        body: `<p>The <b>Colours</b> section of the Decal tab (or <b>Recolour…</b>) lists every colour in the selected decals, including inside vector logos. Click one, then its new colour; it changes at once and Ctrl+Z undoes it.</p>
        <p class="help-muted">Pictures keep their colours: trace them to vector first to change them.</p>`
      },
      {
        id: 'warp',
        title: 'Warp: bend, perspective, slant, wave',
        note: 'Bend a stripe along a curve, narrow one end of a logo for a sloping bonnet, slant it or wave it, with a live preview.',
        words: 'warp bend curve arc perspective taper slope bonnet slant skew wave flag distort',
        related: ['shapes', 'text', 'size'],
        tool: 'warp',
        toolLabel: 'Warp the selected decal',
        body: `<ol class="help-howto"><li>Select a decal and choose <b>Warp</b> in the bar above it.</li><li>Pick <b>Bend</b>, <b>Perspective</b> (and its narrower end), <b>Slant</b> or <b>Wave</b>, and set the amount.</li><li><b>Apply warp</b>.</li></ol>
        <p>Flat-coloured decals stay vector, so they are sharp at any size; with pictures or fades in it, the warped decal prints as a sharp 600 dpi picture. Either way it keeps its original. <b>Adjust warp</b> changes it; <b>Remove warp</b> brings the original back, to change its colours or text before warping again.</p>`
      },
      {
        id: 'mirror',
        title: 'The other side of the car',
        note: 'Mirrored copy makes a flipped copy for the far side of the car; lettering can stay readable.',
        words: 'mirror flip other side left right copy readable keep readable directional arrow',
        related: ['mirror-parts', 'groups', 'repeat'],
        tool: 'mirror-pair',
        toolLabel: 'Make the other side',
        body: `<p><b>Mirrored copy</b>, in the bar above the selection or the Layout tab, makes a flipped copy for directional graphics such as arrows, stripes and slanted shapes. Editable text stays readable.</p>
        <p>Tick <b>Keep readable when mirrored</b> under Print in the Decal tab for a logo that must never be flipped: mirroring then leaves it as it is (in a group it still moves to its mirrored place). In the Layers tab, each part of a group has the same switch.</p>`
      },
      {
        id: 'mirror-parts',
        title: 'Keep parts of a picture readable',
        note: 'For a flat picture with lettering on it: mark the lettering, and mirroring flips the rest but keeps those parts as they are.',
        words: 'mirror picture jpg png lettering readable parts keep badge flag flat',
        related: ['mirror', 'clean-up'],
        tool: 'keep-parts',
        toolLabel: 'Mark readable parts',
        body: `<ol class="help-howto"><li>Select the picture and choose <b>Keep parts readable…</b> under “…” in the bar above it.</li><li>Drag ovals or rectangles over the lettering or badge; the preview shows the mirrored result.</li><li>Save. Every mirror now flips the rest and keeps those parts.</li></ol>
        <p>Everything inside a marked part stays as it is, so it works best for lettering with its own background around it. Mirroring again gives back the original picture.</p>`
      },
      {
        id: 'groups',
        title: 'Groups and their parts',
        note: 'Group a finished design so it moves as one; open it to change its parts.',
        words: 'group ungroup edit group parts children combine ctrl g',
        related: ['layers', 'split-parts', 'lock'],
        body: `<p>Select decals and press <b>Ctrl+G</b> (or <b>Group</b>) to keep them together; <b>Ungroup</b> separates them. <b>Edit group</b> opens its parts to move, resize or recolour them; <b>Apply changes</b> commits them together.</p>
        <p>In the <b>Layers</b> tab, a group’s arrow shows its parts: click one to edit it in its group, or hide it, keep it readable when mirrored or delete it.</p>`
      },
      {
        id: 'lock',
        title: 'Order, lock and delete',
        note: 'Send back and Bring forward change what is on top; Lock keeps a decal from being moved or changed by accident.',
        words: 'order back forward front behind lock unlock delete layer order',
        related: ['layers', 'groups'],
        body: `<p>Under “…” in the bar above a decal, <b>Send back</b> and <b>Bring forward</b> move it behind or in front of others; the <b>Layers</b> tab shows the order, top first. <b>Lock</b> keeps it in place: Auto-arrange leaves it where it is, and its settings cannot change until you click <b>Unlock</b> in the bar. The bin at the end of the bar deletes it (Undo brings it back).</p>`
      },
      {
        id: 'ink-and-cut',
        title: 'On the paper: ink and cut line',
        note: 'Choose per decal whether it prints in colour, on a white backing, or in white ink only, and how it is cut.',
        words: 'ink white backing white only cut line per decal override on the paper',
        related: ['white-ink', 'cut-lines'],
        body: `<p>Under <b>Print</b> in the Decal tab: <b>Ink</b> is Colour artwork, Colour + white backing (for clear decal paper), or White ink only. <b>Cut line</b> follows the sheet’s setting, or this decal’s own: follow its shape, a rectangle, or no cut line.</p>`
      }
    ]
  },
  {
    id: 'layout',
    title: 'Lay out the sheet',
    words: 'Selecting, guides, aligning, repeating, pages, slices',
    topics: [
      {
        id: 'selecting',
        title: 'Select, move and line up',
        note: 'Drag across empty paper to select decals and drag them to move; smart guides line them up with the others.',
        words: 'select move drag marquee nudge snap smart guides align line up equal gaps alt',
        related: ['align', 'loupe', 'layers'],
        body: `<p>Drag across empty paper to select decals; Ctrl- or Shift-click adds or removes one. Drag the selection to move it; the arrow keys nudge it 1 mm (0.1 mm with Shift).</p>
        <h4>Snap and smart guides</h4><p><b>Snap</b>, under the sheet next to the zoom, rounds moves to whole millimetres. <b>Guides</b> snaps the edges and middles of what you drag to the other decals, the page’s middle and its margins, and a pink line shows what they line up with. Equal gaps snap too, beside two decals or half-way between them. Hold <b>Alt</b> to move freely.</p>`
      },
      {
        id: 'loupe',
        title: 'The loupe',
        note: 'Press Z for a lens that magnifies the sheet under the pointer, for small print and fine edges.',
        words: 'loupe magnifier zoom lens z detail small',
        related: ['selecting', 'shortcuts'],
        tool: 'loupe',
        toolLabel: 'Turn the loupe on',
        body: `<p>Press <b>Z</b> (or the magnifier next to the zoom buttons) and a lens follows the pointer over the sheet. Its size and magnification are next to the zoom buttons; <b>Alt+mousewheel</b> changes the magnification. Z or Esc turns it off.</p>`
      },
      {
        id: 'layers',
        title: 'Layers and pages',
        note: 'The Layers tab lists this page’s decals, top first, with a lock for each; the Pages tab holds the sheet’s pages.',
        words: 'layers list order pages add page move to page tabs left',
        related: ['split-parts', 'groups', 'lock', 'pages'],
        body: `<p>The <b>Layers</b> tab on the left lists the decals of this page, the top one first, each with a lock. Groups fold open to show their parts.</p>
        <p>The <b>Pages</b> tab shows every page of the sheet: add one, or move the selection to another page. All pages share the same paper.</p>`
      },
      {
        id: 'align',
        title: 'Align and space',
        note: 'Line decals up with each other, the page or the margins, spread them evenly, or set an exact space between them.',
        words: 'align centre center distribute space spacing evenly margins layout tab',
        related: ['selecting', 'repeat', 'auto-arrange'],
        tool: 'layout:align',
        toolLabel: 'Open Align & space',
        body: `<p>In the <b>Layout</b> tab, <b>Align &amp; space</b> aligns to the selection, the page or the margins, distributes, and sets an exact space between decals, with a note when that is less than the cutting gap.</p>`
      },
      {
        id: 'repeat',
        title: 'Repeat a decal',
        note: 'Rows and columns of copies, shown as ghosts first; or as many as fit, or copies in every free spot.',
        words: 'repeat copies grid rows columns duplicate many fill free space',
        related: ['align', 'numbers', 'auto-arrange'],
        tool: 'layout:repeat',
        toolLabel: 'Open Repeat',
        body: `<ol class="help-howto"><li>Select a decal and choose <b>Repeat</b> above it.</li><li>Set the columns, rows and gaps; ghosts show the copies on the sheet.</li><li><b>Add copies</b>.</li></ol><p><b>Most that fit</b> fills up to the margins; <b>Fill the free space</b> puts copies everywhere they fit.</p>`
      },
      {
        id: 'pages',
        title: 'Pages',
        note: 'How full each page is, and moving the selection to another page.',
        words: 'pages page full move selection another page add page',
        related: ['layers', 'auto-arrange'],
        tool: 'layout:pages',
        toolLabel: 'Open Pages',
        body: `<p>In the Layout tab, <b>Pages</b> shows how full each page is and moves the selection to another page. <b>Add page</b> is in the Pages tab on the left and under the sheet.</p>`
      },
      {
        id: 'auto-arrange',
        title: 'Auto-arrange the sheet',
        note: 'Packs the decals onto the paper at their own sizes, with a before and after to compare; locked decals stay put.',
        words: 'arrange pack auto tidy fit save paper nest',
        related: ['align', 'repeat', 'check-sheet'],
        tool: 'layout:pack',
        toolLabel: 'Open Auto-arrange',
        body: `<p><b>Auto-arrange</b> in the Layout tab packs this page, all pages or the selection, at their original sizes, keeping the cutting gap, and shows the before and after. <b>Fit by shape to save paper</b> moves round and slanted decals closer together than their boxes allow, each still the full gap apart; keep it off for neat rows that are easier to cut by hand. Locked decals stay where they are. Ctrl+Z undoes it.</p>`
      },
      {
        id: 'slice',
        title: 'Print part of a page',
        note: 'Draw a rectangle on the sheet to save it as a decal, print only that area, or export it as a PDF.',
        words: 'slice area crop part region rectangle save print section',
        related: ['save-decal', 'test-print'],
        tool: 'slice',
        toolLabel: 'Print part of a page',
        body: `<p>Choose <b>Print part of a page…</b> in the Pages tab or on the Print on decal paper step, and draw a rectangle, or type its position and size in millimetres. Clip at its edge, or grow it to include whole decals.</p>
        <p>Save the slice to your library, print only that area on the original paper size, or export a cropped PDF. The sheet itself stays as it was.</p>`
      },
      {
        id: 'sheet-paper',
        title: 'Paper, margins and scale',
        note: 'Sheet & paper sets the paper size and orientation, margins, the cutting gap and the model scale.',
        words:
          'paper size a4 a5 letter custom orientation portrait landscape margin gap scale 1:32 1:24 1:43',
        related: ['scale', 'white-ink', 'cut-lines'],
        tool: 'tab:sheet',
        toolLabel: 'Open Sheet & paper',
        body: `<p>Under <b>Sheet &amp; paper</b>, choose A4, A5, US Letter, Photo 4×6 in or a <b>custom size</b> (50–600 mm) for odd decal paper, and the orientation. All pages share that size; changing paper never rescales decals.</p>
        <p>The <b>margins</b> and the <b>cutting gap</b> are checked when you print. White ink and cut lines are set here too.</p>`
      },
      {
        id: 'scale',
        title: 'Model scale',
        note: 'Change the sheet from one scale to another, such as 1:32 to 1:24, with or without resizing the artwork.',
        words: 'scale 1:32 1:24 1:43 1:64 convert resize model',
        related: ['size', 'sheet-paper', 'your-car'],
        tool: 'scale',
        toolLabel: 'Change the scale',
        body: `<p><b>Change model scale…</b> sets the scale the sheet is for. Tick <b>rescale artwork</b> to resize the decals (all of them, or the selection) by the same factor, for example to make a 1:32 sheet for a 1:24 car.</p>`
      }
    ]
  },
  {
    id: 'car',
    title: 'Your car',
    words: 'Fit check, the Car page and your own cars',
    topics: [
      {
        id: 'fit-check',
        title: 'The Fit check',
        note: 'The small car in the corner of the sheet shows the selected decals on the car at their printed size.',
        words: 'fit check preview car panel side top size',
        related: ['car-page', 'your-car'],
        body: `<p>The <b>Fit check</b> at the foot of the right panel shows every selected decal on the car, side or top. Drag one over the car to try its place without moving it on the sheet. Its arrow hides it; the expand button opens the Car page.</p>`
      },
      {
        id: 'car-page',
        title: 'The Car page: the whole livery',
        note: 'Every decal on the side and top views at once: drag decals onto the car and resize them there.',
        words: 'car page livery place decal on car side top view drag resize take off',
        related: ['fit-check', 'your-car', 'my-cars'],
        tool: 'car-page',
        toolLabel: 'Open the Car page',
        body: `<p><b>Car</b> in the top bar shows the whole livery on the side and top views. Every decal of the sheet is listed with where it sits: drag one onto the car, or press <b>Place</b>.</p>
        <p>On the car, drag a decal to move it and a corner to resize it; that is its printed size on the sheet too. Esc cancels, Ctrl+Z undoes. <b>Take off</b> removes it from the car only.</p>
        <p class="help-tip">The car is a guide, not a wrap calculation: confirm the fit with a paper test print.</p>`
      },
      {
        id: 'your-car',
        title: 'Choose your car',
        note: 'Pick one of nine cars sized at your scale, or measure photos of your own model.',
        words:
          'car body gt touring rally group c formula prototype stock car length height photo measure reference',
        related: ['my-cars', 'car-page', 'scale'],
        tool: 'car-settings',
        toolLabel: 'Choose the car',
        body: `<p><b>Your car</b> (the car button on the Car page, or the gear in the Fit check) picks one of nine cars: modern and classic GT, touring saloon, rally hatchback, Group C prototype, classic and modern formula car, modern endurance prototype and stock car, sized from the real car at your scale. Type your model’s length and height on the drawing.</p>
        <p>For your own model, load a straight-on photo, click its nose and tail, and type how long it is.</p>`
      },
      {
        id: 'my-cars',
        title: 'My cars',
        note: 'Save your own measured car once and use it on every sheet.',
        words: 'my cars save car garage own model reuse update rename delete',
        related: ['your-car', 'car-page'],
        tool: 'car-settings',
        toolLabel: 'Open Your car',
        body: `<p>After measuring photos of your own model, <b>Save this car to My cars</b> keeps it, photos and size. It then sits below the included cars, ready to click on any sheet, rename or delete.</p>
        <p>Changed a saved car on a sheet (another photo, new measurements)? <b>Update</b> puts the change into My cars, or <b>Save as a new car</b> keeps both. Each sheet keeps its own copy of the car it uses.</p>`
      }
    ]
  },
  {
    id: 'library',
    title: 'Library & sharing',
    words: 'Your decals, packs and sharing sheets',
    topics: [
      {
        id: 'save-decal',
        title: 'Keep a decal for later',
        note: 'Save to library keeps a design with a name and tags, ready for any sheet.',
        words: 'save decal library keep reuse tags name favourite',
        related: ['decal-library', 'packs'],
        tool: 'save-decal',
        toolLabel: 'Save the selection',
        body: `<ol class="help-howto"><li>Select the decal and choose <b>Save to library</b> under “…” in the bar above it.</li><li>Give it a name and tags.</li><li>Find it in the <b>Library</b> tab on the left and on the <b>Decal Library</b> page.</li></ol><p>Copies on sheets stay independent of the saved one.</p>`
      },
      {
        id: 'decal-library',
        title: 'The Decal Library',
        note: 'Your saved decals on shelves: favourites, recently used, a shelf for every tag, with details and true size.',
        words: 'decal library shelves favourites tags recent details true size used on creator',
        related: ['save-decal', 'packs'],
        tool: 'library',
        toolLabel: 'Open the Decal Library',
        body: `<p><b>Decal Library</b> in the top bar is a page of its own. On the left are your shelves: All decals, Favourites (the star on a card), Recently used, a shelf for every tag, and vector, picture and group decals.</p>
        <p>Click a decal for its details: rename it, add or remove tags, set the creator, see its size at 1:24, 1:32 and 1:43 and next to your car, and which saved sheets hold a copy. <b>Add to sheet</b> (or a double-click) places it. <b>True size</b> shows the collection at its printed size. Select several to tag, add, export or delete them together.</p>`
      },
      {
        id: 'packs',
        title: 'Share decals (packs)',
        note: 'Export saved decals as a .sfdecal pack for someone else, and import theirs.',
        words: 'export import decals pack sfdecal share friend',
        related: ['decal-library', 'share-sheets'],
        tool: 'export-pack',
        toolLabel: 'Export a decal pack',
        body: `<p><b>Export a decal pack</b> (in the Library tab, or on the Decal Library page) saves the decals you choose as a <b>.sfdecal</b> pack, with their fonts. <b>Import a decal pack</b>, or dropping a pack on the Decal Library page, adds theirs as independent copies.</p>`
      },
      {
        id: 'share-sheets',
        title: 'Share sheets',
        note: 'Send one or more sheets as an editable .sfsheet file; import theirs as copies while your work stays open.',
        words: 'share sheet sfsheet send friend export import pages',
        related: ['workshop', 'packs', 'backups'],
        tool: 'print:share',
        toolLabel: 'Open Share & back up',
        body: `<p><b>Print &amp; share → Share &amp; back up</b>, or <b>Share…</b> in the Workshop, saves sheets as one editable <b>.sfsheet</b>; <b>Choose pages…</b> includes only the pages you want. Importing sheets adds independent copies while your current work stays open.</p>`
      }
    ]
  },
  {
    id: 'print',
    title: 'Print & cut',
    words: 'Checks, test print, decal paper, white ink and cutting',
    topics: [
      {
        id: 'print-share',
        title: 'Print & share, step by step',
        note: 'Check the sheet, print a test, print on decal paper, cut out, and share: one step at a time, with the printed page in view.',
        words: 'print share steps pdf export page workflow',
        related: ['check-sheet', 'test-print', 'decal-paper', 'cutter'],
        tool: 'sharing',
        toolLabel: 'Open Print & share',
        body: `<p><b>Print &amp; share</b> in the top bar goes step by step, with the printed page in view:</p>
        <ol class="help-howto"><li><b>Check the sheet</b>: every problem with a fix.</li><li><b>Test print</b>: a plain-paper proof to measure.</li><li><b>Print on decal paper</b>: paper, white ink and printed cut lines, then the PDF.</li><li><b>Cut out</b>: a PDF with cut lines, or a package for your cutting machine.</li><li><b>Share &amp; back up</b>: sheets, decals and the complete backup.</li></ol>`
      },
      {
        id: 'check-sheet',
        title: 'Check the sheet',
        note: 'Every problem on the page, numbered, with a fix next to each: outside the margin, too close together, blurry pictures, missing white ink.',
        words: 'check problems warnings print notes margin gap resolution blurry ppi fix',
        related: ['print-share', 'auto-arrange', 'white-ink'],
        tool: 'print:check',
        toolLabel: 'Check the sheet',
        body: `<p><b>Check the sheet</b> numbers every problem on the page with a fix: <b>Move inside the margin</b>, <b>Move to free space</b>, <b>Turn on white ink</b>, <b>Trace to vector</b>. Ctrl+Z undoes a fix. Whether decals are too close is measured between their real shapes, not their boxes. The print notes in the status bar and the Export menu list the same things.</p>`
      },
      {
        id: 'test-print',
        title: 'Test print on plain paper',
        note: 'Print a proof on plain paper at 100 % and measure the bar, before using decal paper.',
        words: 'test print proof plain paper 100% actual size measure bar ruler',
        related: ['decal-paper', 'car-page'],
        tool: 'print:proof',
        toolLabel: 'Open Test print',
        body: `<ol class="help-howto"><li>In Print &amp; share, choose <b>Test print</b> and save the proof.</li><li>Print it at <b>Actual size / 100 %</b>, with Fit to page off.</li><li>Measure the bars: they show their length in millimetres. Hold the decals against your model.</li></ol>`
      },
      {
        id: 'decal-paper',
        title: 'Print on decal paper',
        note: 'Choose clear or white decal paper, white ink and printed cut lines, then save the PDF.',
        words: 'decal paper clear white print pdf export waterslide',
        related: ['white-ink', 'cut-lines', 'test-print'],
        tool: 'print:print',
        toolLabel: 'Open Print on decal paper',
        body: `<p><b>Print on decal paper</b> sets clear or white paper, white ink, cut lines and the PDF’s colours, then saves the PDF. The hatched preview shows where white ink goes. Print at 100 %.</p><p><b>RGB</b> suits a home printer. <b>CMYK</b> suits a print shop or a printer with its own software (RIP): choose the profile of the printer or paper if you have one, or use the standard one. White ink and CutContour stay spot colours either way.</p><p>The save window opens in the folder you exported to last.</p>`
      },
      {
        id: 'white-ink',
        title: 'White ink',
        note: 'For clear decal paper: white under the colours, or white on its own, on printers with a white ink channel.',
        words: 'white ink backing spot channel clear paper alps oki underbase',
        related: ['ink-and-cut', 'decal-paper'],
        tool: 'tab:sheet',
        toolLabel: 'Open Sheet & paper',
        body: `<p>Turn on white ink under <b>Sheet &amp; paper</b> or on Print on decal paper, and set the spot name your printer expects. On clear paper, every decal then gets <b>Colour + white backing</b>, and so does each decal you add. Set a decal to <b>Colour artwork</b> or <b>White ink only</b> under On the paper to change that. Turning white ink off, or choosing white paper, takes the backing away again.</p>
        <p>The PDF carries the white as sharp vector shapes that follow each decal exactly, in the spot colour you name. <b>Pull white in</b>, on Print on decal paper, makes the white under the colours up to 0.5 mm smaller, so no white rim shows when the inks land slightly apart; 0.1 mm is a good start. Confirm the ink order and spot name with your printer or print shop; this has not been tried on every printer. RGB artwork is kept; PDF/X is not provided.</p>`
      },
      {
        id: 'cut-lines',
        title: 'Cut lines',
        note: 'Cut lines follow each decal’s shape or form a rectangle, a set distance around the artwork; dashed lines on the sheet show them.',
        words: 'cut line cutting offset shape rectangle contour scissors dashed',
        related: ['cutter', 'ink-and-cut'],
        tool: 'tab:sheet',
        toolLabel: 'Open Sheet & paper',
        body: `<p>Under <b>Sheet &amp; paper → Cut lines</b>, choose whether cut lines <b>follow the decal shape</b> or form a <b>rectangle</b>, and how far they sit around the artwork (1 mm by default). Nearby parts such as letters share one cut line; holes are not cut. Override a single decal under On the paper.</p>
        <p>To print them, turn on <b>Cut lines around each decal</b> on Print on decal paper. <b>Printed line</b> is a thin dark line to cut along by hand or scan with a ScanNCut. <b>CutContour</b> is a line in its own spot colour for print-and-cut machines such as Roland and Mimaki, which cut along it and do not print it; a home printer prints it as a thin magenta line. Always test on plain paper first.</p>`
      },
      {
        id: 'cutter',
        title: 'Cutting machines',
        note: 'A ready folder for Silhouette, Cricut or Brother ScanNCut, with instructions.',
        words: 'cutter silhouette cricut scanncut brother print and cut machine dxf export',
        related: ['cut-lines', 'decal-paper'],
        tool: 'print:cut',
        toolLabel: 'Open Cut out',
        body: `<p><b>Cut out</b> (or <b>Export for cutter…</b>) saves a folder for Silhouette Studio (the free Basic edition too), Cricut Design Space or Brother ScanNCut, with an INSTRUCTIONS.txt. Each decal becomes a 300 DPI PNG with a white border along its cut line, and sheet files keep the exact layout: a page PNG with DXF cut lines for Silhouette, or an SVG with print and cut layers. The cutter software adds its own registration marks.</p>`
      }
    ]
  },
  {
    id: 'settings',
    title: 'Settings & safety',
    words: 'Look, backups, recovering sheets and updates',
    topics: [
      {
        id: 'settings',
        title: 'Settings',
        note: 'The light or dark look, where Decals opens, backups, your workspace folder and updates.',
        words: 'settings preferences theme light dark start workspace folder storage',
        related: ['backups', 'updates', 'fonts'],
        tool: 'settings',
        toolLabel: 'Open Settings',
        body: `<p><b>Settings</b> in the top bar: the <b>light or dark</b> look (sheets print the same either way), whether Decals opens on the <b>Workshop</b> or straight in the editor, <b>Backups</b>, <b>Your workspace</b> (where your work is kept and how much room it takes), <b>Get a sheet back</b> and <b>Updates</b>. The <b>Fonts</b> tab shows the sheet’s fonts and the fonts on this computer.</p>`
      },
      {
        id: 'backups',
        title: 'Back up everything',
        note: 'One file with every sheet, the library, your cars and all fonts; restore it here or on another computer.',
        words: 'backup back up restore complete safe file computer move',
        related: ['recover', 'settings'],
        tool: 'complete-backup',
        toolLabel: 'Back up now',
        body: `<p><b>Settings → Backups → Back up now</b> saves one file with every sheet, the decal library, My cars and all fonts. <b>Restore…</b> brings it back, here or on another computer. Decals reminds you after two weeks without a backup (you can turn that off). The save window opens in the folder of your last backup, apart from your exports.</p>`
      },
      {
        id: 'recover',
        title: 'Get a sheet back',
        note: 'Bring back a deleted sheet, an earlier save or an automatic snapshot, as a separate copy.',
        words: 'recover restore deleted sheet history snapshot earlier version lost',
        related: ['saving', 'workshop', 'backups'],
        tool: 'recover-workspace',
        toolLabel: 'Recover a sheet',
        body: `<p><b>Recover a sheet…</b> (Settings → Get a sheet back) brings back deleted sheets and automatic snapshots. In the Workshop, a sheet’s <b>History</b> opens any earlier save. Each opens as a separate copy, so nothing you have now is replaced.</p>`
      },
      {
        id: 'updates',
        title: 'Updates',
        note: 'Decals checks once at start whether a newer version exists, and never installs anything by itself.',
        words: 'update new version download install release check',
        related: ['settings'],
        tool: 'settings',
        toolLabel: 'Open Settings',
        body: `<p>About 5 seconds after it starts, Decals asks GitHub once for the newest published release; nothing about you or your sheets is sent. When a newer version exists, a window shows what is new and the file for your computer.</p>
        <p><b>Download</b> saves it in Downloads and checks it; <b>Skip this version</b> hides the window until an even newer one. Close Decals, then install the new version as before: your sheets and decals stay in Documents/SlotForge Decals. <b>Settings → Updates</b> has Check now and turns the check off.</p>`
      }
    ]
  }
];
if (typeof module === 'object') module.exports = HELP_GROUPS;

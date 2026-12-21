// The shapes of a sheet and its decals, shared by the window (renderer) and the desktop side (src),
// which both use renderer/model.ts.

/**
 * A decal on a sheet (DM.item makes one). Every kind has the fields below; each kind adds its own
 * (text, svg, src, children, ratio, …), which are typed loosely for now.
 */
interface SheetItem {
  id: string;
  kind: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  page: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  locked: boolean;
  ink: string;
  /** White backing the sheet added when white ink was turned on (taken away again when it is off). */
  autoInk?: boolean;
  /** Where the decal sits on each car view ('side', 'top'), in mm on the car picture. */
  carPositions?: Record<string, { x: number; y: number }>;
  /** A part of a group that is not drawn or printed (hidden from the Layers tab). */
  hidden?: boolean;
  /** Mirroring leaves this decal unflipped (it still moves to its mirrored place in a group). */
  keepReadable?: boolean;
  /** A picture's parts (in its pixels) that stay unflipped when it is mirrored (mirror-parts.ts). */
  keepParts?: { shape: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number }[];
  /**
   * A fill that fades from `fill` into `to` (drawn shapes and text): along `angle` (degrees, 0 is
   * left to right) or out from the middle. `toAlpha` 0 fades into nothing; `mid` (0.05–0.95) is
   * where the two colours meet half-way.
   */
  gradient?: SheetGradient;
  /** A second outline around the first (drawn shapes and text), in mm, inside the decal's box. */
  outline2?: { width: number; color: string };
  /** A warped decal (a picture) keeps the decal it was made from, and how it was warped. */
  warpSource?: SheetItem;
  warp?: WarpSettings;
  /** A group's or slice's decals, laid out in its baseW × baseH frame. */
  children?: SheetItem[];
  /** A polygon's corners, as [x, y] shares of its box (0–1). */
  points?: number[][];
  /** A path's contours: points with their handles, as shares of its box. */
  pathContours?: { closed: boolean; nodes: { p: number[]; i: number[]; o: number[] }[] }[];
  [field: string]: any;
}

/** A saved look for drawn shapes and text (decal-styles.ts). */
interface DecalStyle {
  id: string;
  name: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  gradient?: SheetGradient;
  outline2?: { width: number; color: string };
  text?: { font: string; bold: boolean; italic: boolean; spacing: number };
}

/** How a warped decal is warped (warp.ts). */
interface WarpSettings {
  type: 'bend' | 'taper' | 'slant' | 'wave';
  /** -100–100 (taper 0–100): how strongly. */
  amount: number;
  /** Taper: the end that gets narrower. */
  edge?: 'right' | 'left' | 'top' | 'bottom';
  /** Wave: how many waves along the length. */
  waves?: number;
}

interface SheetGradient {
  type: 'linear' | 'radial';
  to: string;
  toAlpha: number;
  angle: number;
  mid: number;
}

/** A rectangle in millimetres on the sheet. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A font embedded in a sheet or pack. */
interface SheetFont {
  family: string;
  name?: string;
  /** The font file as a data: URL. */
  data: string;
  [field: string]: any;
}

/** How the decals are cut out (Print & share). */
interface CutSettings {
  mode: 'shape' | 'rect' | 'none';
  /** Grown around the artwork, 0–5 mm. */
  offset: number;
  preview: boolean;
  pdfLines: boolean;
  /** printed: a thin dark line; contour: a CutContour spot line for print-and-cut machines. */
  pdfLineStyle: 'printed' | 'contour';
}

/** A photo of your own model for one view; bounds is the part from nose to tail, in pixels. */
interface CarReference {
  src: string;
  width: number;
  height: number;
  bounds?: { x: number; y: number; w: number; h: number };
}

/** My cars: your own model, saved once to use on any sheet (DM.validateCar checks one). */
interface SavedCar {
  id: string;
  name: string;
  /** The model's measurements in mm: nose to tail, seen from above, and from the side. */
  length: number;
  width: number;
  height: number;
  side: CarReference | null;
  top: CarReference | null;
  added: string;
  updated: string;
}

/** A sheet of decals (DM.project makes one; DM.validateProject checks one read from a file). */
interface SheetProject {
  id: string;
  name: string;
  added: string;
  updated: string;
  pageSize: string;
  customPage?: { w: number; h: number };
  orientation: string;
  /** Model scale: 24 means 1:24. */
  scale: number;
  margin: number;
  gap: number;
  pages: number;
  items: SheetItem[];
  fonts: SheetFont[];
  paper: string;
  whiteInk: boolean;
  spotName: string;
  /** The white under the colours is this much smaller than the colours, 0–0.5 mm. */
  whiteChoke: number;
  /** The PDF's colours: rgb, or cmyk converted with `profile` (an ICC file in the workspace's Profiles, '' = default). */
  pdfColour: 'rgb' | 'cmyk';
  profile: string;
  preview: {
    view: string;
    body: string;
    length: number;
    width: number;
    height: number;
    [field: string]: any;
  };
  cut: CutSettings;
  [field: string]: any;
}

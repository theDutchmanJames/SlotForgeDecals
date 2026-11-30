// Shared by the window (renderer) and the desktop side (src), which both use renderer/model.js.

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
  [field: string]: any;
}

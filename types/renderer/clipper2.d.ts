/** The parts of vendor/clipper2/clipper2.js (Clipper2, polygon offsets and booleans) the app uses. */
interface ClipperPoint {
  x: number;
  y: number;
}
declare var Clipper2: {
  JoinType: { Miter: number; Square: number; Bevel: number; Round: number };
  EndType: { Polygon: number };
  ClipType: { Intersection: number; Union: number; Difference: number; Xor: number };
  FillRule: { EvenOdd: number; NonZero: number };
  inflatePathsD(
    paths: ClipperPoint[][],
    delta: number,
    join: number,
    end: number,
    miterLimit?: number,
    precision?: number,
    arcTolerance?: number
  ): ClipperPoint[][];
  booleanOpD(
    type: number,
    subject: ClipperPoint[][],
    clip: ClipperPoint[][] | null,
    rule: number,
    precision?: number
  ): ClipperPoint[][];
  simplifyPathsD(paths: ClipperPoint[][], epsilon: number, closed?: boolean): ClipperPoint[][];
  areaD(path: ClipperPoint[]): number;
};

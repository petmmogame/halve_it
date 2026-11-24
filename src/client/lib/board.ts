import type { Pt } from '../../shared/geometry';

/** Where a pointer is on a board, in board units (0..100), or null before the board is laid out. */
export const pointOnBoard = (svg: SVGSVGElement | null, e: { clientX: number; clientY: number }): Pt | null => {
  const matrix = svg?.getScreenCTM();
  if (!matrix) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  return [p.x, p.y];
};

import { clamp, makeId, safeBounds, sameSpec } from './model';
import type { BoardState, Piece, Spec } from './model';

export type FillMode = 'matrix' | 'honeycomb';
export const MAX_FILL_PIECES = 2000;

export function fillBoard(board: BoardState, spec: Spec, artId: string, spacing: number, mode: FillMode): Piece[] | null {
  const bounds = safeBounds(board);
  if (spec.width > bounds.width || spec.height > bounds.height) return [];
  const pitchX = spec.width + clamp(spacing, -(spec.width / 2), 10);
  const pitchY = (mode === 'honeycomb' && spec.shape === 'circle' ? Math.sqrt(3) / 2 : 1)
    * (spec.height + clamp(spacing, -(spec.height / 2), 10));
  const maxX = bounds.width - spec.width;
  const maxY = bounds.height - spec.height;

  const rows = Math.floor(maxY / pitchY + 1e-8) + 1;
  const columns = Math.floor(maxX / pitchX + 1e-8) + 1;
  const positions: { x: number; y: number }[] = [];
  const staggeredColumns = Math.max(0, Math.floor(maxX / pitchX - 0.5 + 1e-8) + 1);
  const stagger = mode === 'honeycomb' && staggeredColumns > 0;
  const fullRows = stagger ? Math.ceil(rows / 2) : rows;
  const count = fullRows * columns + (rows - fullRows) * staggeredColumns;
  if (count > MAX_FILL_PIECES) return null;
  const usedWidth = Math.max((columns - 1) * pitchX, stagger && rows > 1 ? (staggeredColumns - 0.5) * pitchX : 0);
  const startX = bounds.left + (bounds.width - usedWidth) / 2;
  const startY = bounds.top + (bounds.height - (rows - 1) * pitchY) / 2;
  for (let row = 0; row < rows; row++) {
    const shifted = stagger && row % 2 === 1;
    const rowColumns = shifted ? staggeredColumns : columns;
    for (let column = 0; column < rowColumns; column++) {
      positions.push({ x: startX + (column + (shifted ? 0.5 : 0)) * pitchX, y: startY + row * pitchY });
    }
  }
  return positions.map((position) => ({ ...spec, ...position, artId, id: makeId(), angle: 0 }));
}

export function mirrorBoard(board: BoardState): Piece[] {
  const copies: Piece[] = [];
  const middle = board.width / 2;
  for (const piece of board.pieces) {
    if (piece.x >= middle - 0.01) continue;
    const x = board.width - piece.x;
    const angle = (360 - piece.angle) % 360;
    const alreadyPlaced = [...board.pieces, ...copies].some((item) =>
      item.artId === piece.artId && sameSpec(item, piece)
      && Math.abs(item.x - x) < 0.01 && Math.abs(item.y - piece.y) < 0.01 && item.angle === angle);
    if (!alreadyPlaced) copies.push({ ...piece, x, angle, id: makeId() });
  }
  return copies;
}

import { clamp, makeId, safeBounds, sameSpec } from './model';
import type { BoardState, Piece, Spec } from './model';

export type FillMode = 'matrix' | 'honeycomb';
export type FillOrder = 'sequential' | 'random';

export interface FillMaterial {
  artId: string;
  spec: Spec;
}

export const MAX_FILL_PIECES = 2000;

function shuffle<T>(items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

export function fillBoard(
  board: BoardState, materials: readonly FillMaterial[], spacing: number, mode: FillMode, order: FillOrder,
): Piece[] | null {
  if (!materials.length) return [];
  const bounds = safeBounds(board);
  // Each position must fit any of the selected materials at its original size.
  let width = 0;
  let height = 0;
  let allCircular = true;
  for (const { spec } of materials) {
    width = Math.max(width, spec.width);
    height = Math.max(height, spec.height);
    allCircular &&= spec.shape === 'circle';
  }
  if (width > bounds.width || height > bounds.height) return [];
  const pitchX = width + clamp(spacing, -(width / 2), 10);
  const pitchY = (mode === 'honeycomb' && allCircular ? Math.sqrt(3) / 2 : 1)
    * (height + clamp(spacing, -(height / 2), 10));
  const maxX = bounds.width - width;
  const maxY = bounds.height - height;

  const rows = Math.floor(maxY / pitchY + 1e-8) + 1;
  const columns = Math.floor(maxX / pitchX + 1e-8) + 1;
  const staggeredColumns = Math.max(0, Math.floor(maxX / pitchX - 0.5 + 1e-8) + 1);
  const stagger = mode === 'honeycomb' && staggeredColumns > 0;
  const fullRows = stagger ? Math.ceil(rows / 2) : rows;
  const count = fullRows * columns + (rows - fullRows) * staggeredColumns;
  if (count > MAX_FILL_PIECES) return null;
  const usedWidth = Math.max((columns - 1) * pitchX, stagger && rows > 1 ? (staggeredColumns - 0.5) * pitchX : 0);
  const startX = bounds.left + (bounds.width - usedWidth) / 2;
  const startY = bounds.top + (bounds.height - (rows - 1) * pitchY) / 2;
  let sequence = materials;
  if (order === 'random' && materials.length > 1) {
    const shuffled = shuffle([...materials]);
    // Distribute copies evenly before shuffling the positions.
    sequence = shuffle(Array.from({ length: count }, (_, index) => shuffled[index % shuffled.length]));
  }
  const pieces: Piece[] = [];
  for (let row = 0; row < rows; row++) {
    const shifted = stagger && row % 2 === 1;
    const rowColumns = shifted ? staggeredColumns : columns;
    for (let column = 0; column < rowColumns; column++) {
      const { spec, artId } = sequence[pieces.length % sequence.length];
      pieces.push({ ...spec, artId, id: makeId(), angle: 0,
        x: startX + (column + (shifted ? 0.5 : 0)) * pitchX, y: startY + row * pitchY,
      });
    }
  }
  return pieces;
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

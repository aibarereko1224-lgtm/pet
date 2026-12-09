import { clamp } from './model';
import type { Spec } from './model';

export interface Point {
  x: number;
  y: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export interface CropRect extends Point, ImageSize {}

export interface CropGrid {
  rows: number;
  columns: number;
  margin: number;
  rowGap: number;
  columnGap: number;
  offset: Point;
}

export interface FreeCrop {
  id: string;
  center: Point;
  size: number;
}

export function gridLimits(image: ImageSize, grid: CropGrid) {
  const { width, height } = image;
  const { rows, columns, margin } = grid;
  return {
    margin: Math.max(0, Math.floor(Math.min((width - columns) / 2, (height - rows) / 2))),
    rowGap: rows > 1 ? Math.max(0, Math.floor((height - 2 * margin - rows) / (rows - 1))) : 0,
    columnGap: columns > 1 ? Math.max(0, Math.floor((width - 2 * margin - columns) / (columns - 1))) : 0,
  };
}

export function fitGrid(image: ImageSize, grid: CropGrid): CropGrid {
  const margin = clamp(grid.margin, 0, gridLimits(image, grid).margin);
  const limits = gridLimits(image, { ...grid, margin });
  return {
    ...grid, margin,
    rowGap: clamp(grid.rowGap, 0, limits.rowGap),
    columnGap: clamp(grid.columnGap, 0, limits.columnGap),
    offset: { x: clamp(grid.offset.x, -margin, margin), y: clamp(grid.offset.y, -margin, margin) },
  };
}

export function gridCells(image: ImageSize, grid: CropGrid, spec: Spec) {
  const { rows, columns, margin, rowGap, columnGap, offset } = grid;
  const width = (image.width - 2 * margin - (columns - 1) * columnGap) / columns;
  const height = (image.height - 2 * margin - (rows - 1) * rowGap) / rows;
  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = margin + offset.x + column * (width + columnGap);
    const y = margin + offset.y + row * (height + rowGap);
    const scale = Math.min(width / spec.width, height / spec.height);
    const cropWidth = spec.width * scale;
    const cropHeight = spec.height * scale;
    return {
      row, column, bounds: { x, y, width, height },
      crop: { x: x + (width - cropWidth) / 2, y: y + (height - cropHeight) / 2, width: cropWidth, height: cropHeight },
    };
  });
}

export function maxFreeSize(image: ImageSize, spec: Spec) {
  return Math.max(1, Math.floor(Math.min(image.width / spec.width, image.height / spec.height) * Math.max(spec.width, spec.height)));
}

export function freeRect(selection: FreeCrop, image: ImageSize, spec: Spec): CropRect {
  const max = maxFreeSize(image, spec);
  const scale = clamp(selection.size, Math.min(4, max), max) / Math.max(spec.width, spec.height);
  const width = spec.width * scale;
  const height = spec.height * scale;
  return {
    x: clamp(selection.center.x - width / 2, 0, image.width - width),
    y: clamp(selection.center.y - height / 2, 0, image.height - height),
    width, height,
  };
}

export async function cropToPng(
  image: HTMLImageElement, rect: CropRect, shape: Spec['shape'],
): Promise<Blob> {
  const limit = 2048 / Math.max(rect.width, rect.height);
  const scale = Math.min(1, limit);
  const width = Math.max(1, Math.round(rect.width * scale));
  const height = Math.max(1, Math.round(rect.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG encoding failed'));
    }, 'image/png'));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

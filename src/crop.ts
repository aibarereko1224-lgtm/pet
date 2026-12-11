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
  frame: CropRect;
  size: number;
  offsets: Record<string, Point>;
}

export interface ResizeDirection {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export interface FreeCrop {
  id: string;
  center: Point;
  size: number;
}

export function moveCrop(rect: CropRect, bounds: CropRect, delta: Point): CropRect {
  return {
    ...rect,
    x: clamp(rect.x + delta.x, bounds.x, bounds.x + Math.max(0, bounds.width - rect.width)),
    y: clamp(rect.y + delta.y, bounds.y, bounds.y + Math.max(0, bounds.height - rect.height)),
  };
}

export function resizeGridFrame(frame: CropRect, image: ImageSize, delta: Point, direction: ResizeDirection, minimum: ImageSize): CropRect {
  const right = frame.x + frame.width;
  const bottom = frame.y + frame.height;
  const left = direction.x < 0 ? clamp(frame.x + delta.x, 0, right - minimum.width) : frame.x;
  const top = direction.y < 0 ? clamp(frame.y + delta.y, 0, bottom - minimum.height) : frame.y;
  return {
    x: left,
    y: top,
    width: direction.x > 0 ? clamp(right + delta.x, left + minimum.width, image.width) - left : right - left,
    height: direction.y > 0 ? clamp(bottom + delta.y, top + minimum.height, image.height) - top : bottom - top,
  };
}

export function gridCells(grid: CropGrid, spec: Spec) {
  const { rows, columns, frame, size, offsets } = grid;
  const width = frame.width / columns;
  const height = frame.height / rows;
  const scale = Math.min(width / spec.width, height / spec.height) * size / 100;
  const cropWidth = spec.width * scale;
  const cropHeight = spec.height * scale;
  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const id = `${row}:${column}`;
    const x = frame.x + column * width;
    const y = frame.y + row * height;
    const offset = offsets[id];
    const centered = { x: x + (width - cropWidth) / 2, y: y + (height - cropHeight) / 2, width: cropWidth, height: cropHeight };
    return {
      id, row, column, bounds: { x, y, width, height },
      crop: moveCrop(centered, frame, { x: (offset?.x ?? 0) * width, y: (offset?.y ?? 0) * height }),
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

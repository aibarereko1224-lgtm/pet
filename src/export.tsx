import { toPng } from 'html-to-image';
import { BoardArtwork } from './Board';
import { boardSurface, describeSpec } from './model';
import type { Art, BoardState, Spec } from './model';

function exportInfo(board: BoardState) {
  const bySpec = new Map<string, { spec: Spec; count: number }>();
  for (const piece of board.pieces) {
    const key = describeSpec(piece);
    const previous = bySpec.get(key);
    if (previous) previous.count++;
    else bySpec.set(key, { count: 1, spec: piece });
  }
  return {
    title: `痛包尺寸：${board.width} × ${board.height} mm  ｜  总食量：${board.pieces.length} 个`,
    specs: [...bySpec].map(([label, { count }]) => `${label} × ${count}`),
  };
}

function outputSize(board: BoardState) {
  const scale = 960 / Math.max(board.width, board.height);
  return { scale, width: Math.ceil(board.width * scale), height: Math.ceil(board.height * scale) };
}

export function ExportArtwork({ board, art }: { board: BoardState; art: Art[] }) {
  const { scale, width } = outputSize(board);
  const { title, specs } = exportInfo(board);
  return (
    <div className="export-artwork" style={{ width }}>
      <BoardArtwork board={{ ...board, grid: false, safe: false }} art={art} scale={scale} />
      <div className="export-meta">
        <strong>{title}</strong>
        {!!specs.length && <div>{specs.map((label) => <span key={label}>{label}</span>)}</div>}
      </div>
    </div>
  );
}

function drawImageFit(ctx: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number, height: number, contain = false) {
  const fitWidth = width / image.naturalWidth;
  const fitHeight = height / image.naturalHeight;
  const scale = contain ? Math.min(fitWidth, fitHeight) : Math.max(fitWidth, fitHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  ctx.drawImage(image, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2, imageWidth, imageHeight);
}

function paintSurface(ctx: CanvasRenderingContext2D, board: BoardState, width: number, height: number) {
  const { color, gradient } = boardSurface(board);
  ctx.fillStyle = color;
  if (gradient) {
    const radians = gradient.angle * Math.PI / 180;
    const dx = Math.sin(radians);
    const dy = -Math.cos(radians);
    // CSS projects the rectangle onto the gradient direction to position the endpoints.
    const halfLength = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
    const paint = ctx.createLinearGradient(
      width / 2 - halfLength * dx, height / 2 - halfLength * dy,
      width / 2 + halfLength * dx, height / 2 + halfLength * dy,
    );
    gradient.stops.forEach((stop, index) => paint.addColorStop(index / (gradient.stops.length - 1), stop));
    ctx.fillStyle = paint;
  }
  ctx.fillRect(0, 0, width, height);
  if (board.swatch === 'mesh') {
    ctx.fillStyle = '#766b5b2c';
    for (let x = 0; x < width; x += 4) ctx.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1);
  }
}

async function loadImage(url: string) {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = reject;
    image.src = url;
  });
  return image;
}

async function exportWithCanvas(board: BoardState, art: Art[], ratio: number) {
  const { scale, width, height } = outputSize(board);
  const { title, specs } = exportInfo(board);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const lineWidth = width - 24;
  const font = '13px sans-serif';
  ctx.font = font;
  const lines: string[] = [];
  for (const word of [title, ...specs]) {
    if (word === title || lines.length === 1) {
      lines.push(word);
      continue;
    }
    const next = `${lines[lines.length - 1]}  ·  ${word}`;
    if (ctx.measureText(next).width <= lineWidth) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  const longest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  const footerHeight = 20 + lines.length * 19;
  canvas.width = Math.ceil(Math.max(width, longest + 24) * ratio);
  canvas.height = (height + footerHeight) * ratio;
  ctx.scale(ratio, ratio);
  const contentWidth = canvas.width / ratio;
  const offset = (contentWidth - width) / 2;
  ctx.fillStyle = '#f9f7f0';
  ctx.fillRect(0, 0, contentWidth, height + footerHeight);
  ctx.save();
  ctx.translate(offset, 0);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  paintSurface(ctx, board, width, height);
  if (board.background) {
    drawImageFit(ctx, await loadImage(board.background), 0, 0, width, height);
  }
  const used = new Set(board.pieces.map((piece) => piece.artId));
  const images = new Map(await Promise.all(art.filter(({ id }) => used.has(id)).map(async ({ id, url }) =>
    [id, await loadImage(url)] as const)));
  for (const piece of board.pieces) {
    const image = images.get(piece.artId);
    const w = piece.width * scale;
    const h = piece.height * scale;
    ctx.save();
    ctx.translate(piece.x * scale, piece.y * scale);
    ctx.rotate(piece.angle * Math.PI / 180);
    ctx.beginPath();
    if (piece.shape === 'circle') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI);
    else if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.08);
    else ctx.rect(-w / 2, -h / 2, w, h);
    if (piece.kind === 'doll') {
      ctx.clip();
      if (image) drawImageFit(ctx, image, -w / 2, -h / 2, w, h, true);
      ctx.restore();
      continue;
    }
    ctx.shadowColor = '#37291f68';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#c9b5a2';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    if (image) drawImageFit(ctx, image, -w / 2, -h / 2, w, h);
    const gloss = ctx.createRadialGradient(-w / 4, -h / 3, 0, -w / 4, -h / 3, Math.max(w, h) * 0.8);
    gloss.addColorStop(0, '#ffffff42');
    gloss.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gloss;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#ffffff7a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.font = font;
  ctx.fillStyle = '#405346';
  lines.forEach((line, index) => ctx.fillText(line, 12, height + 20 + 19 * index));
  const dataUrl = canvas.toDataURL('image/png');
  if (!dataUrl.startsWith('data:image/png;base64,')) throw new Error('PNG encoding failed');
  return dataUrl;
}

export async function renderPng(node: HTMLElement, board: BoardState, art: Art[], ratio: number) {
  const ua = navigator.userAgent;
  const usesWebKit = /iPad|iPhone|iPod/.test(ua) || (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg/.test(ua));
  if (!usesWebKit) {
    try {
      await Promise.all(Array.from(node.querySelectorAll('img'), (image) => image.decode?.()));
      const dataUrl = await toPng(node, { pixelRatio: ratio, skipFonts: true });
      if (dataUrl.startsWith('data:image/png;base64,')) return dataUrl;
    } catch {
      // Some in-app webviews do not rasterize SVG foreignObject content.
    }
  }
  return exportWithCanvas(board, art, ratio);
}

export interface BagPreset {
  id: string;
  category: 'WEGO热门' | '通用/大食量' | '特色/娃痛';
  name: string;
  widthMm: number;
  heightMm: number;
  boardWidthMm?: number;
  boardHeightMm?: number;
  tip: string;
}

export const BAG_PRESETS: BagPreset[] = [
  { id: 'wego-s-classic', category: 'WEGO热门', name: 'WEGO S号 (经典款)', widthMm: 276, heightMm: 198, tip: '58mm吧唧约28个' },
  { id: 'wego-s-ribbon', category: 'WEGO热门', name: 'WEGO S号 (丝带绑带)', widthMm: 283, heightMm: 214, tip: '58mm吧唧约24个' },
  { id: 'wego-s-arc', category: 'WEGO热门', name: 'WEGO S号 (单肩弧形)', widthMm: 285, heightMm: 200, tip: '58mm吧唧约28个' },
  { id: 'wego-s-3d', category: 'WEGO热门', name: 'WEGO S号 (立体痛层)', widthMm: 300, heightMm: 230, tip: '立体痛层/适合厚谷或娃' },
  { id: 'wego-l-classic', category: 'WEGO热门', name: 'WEGO L号 (经典款)', widthMm: 348, heightMm: 258, tip: '58mm吧唧约56个' },
  { id: 'wego-l-ribbon', category: 'WEGO热门', name: 'WEGO L号 (丝带绑带)', widthMm: 353, heightMm: 282, tip: '58mm吧唧约48个' },
  { id: 'b5-canvas', category: '通用/大食量', name: '日系 B5 布面痛', widthMm: 290, heightMm: 200, boardWidthMm: 265, boardHeightMm: 185, tip: '标配B5扎板 (26.5×18.5cm)' },
  { id: 'a3-large', category: '通用/大食量', name: '大食量 A3 痛包', widthMm: 400, heightMm: 322, tip: '58mm吧唧约70个 (满包较重)' },
  { id: 'satin-bag', category: '特色/娃痛', name: '缎光痛 (横款)', widthMm: 315, heightMm: 195, tip: '58mm×15 / 75mm×8 / 15cm娃×2' },
  { id: 'vertical-lace', category: '特色/娃痛', name: '竖款丝带蕾丝痛', widthMm: 210, heightMm: 280, boardWidthMm: 190, boardHeightMm: 260, tip: '竖版构图，建议扎板19×26cm' },
  { id: 'moto-small', category: '特色/娃痛', name: '机车痛 (小号长条)', widthMm: 290, heightMm: 135, tip: '可放3-4只10cm娃' },
  { id: 'moto-large', category: '特色/娃痛', name: '机车痛 (大号长条)', widthMm: 340, heightMm: 170, tip: '可放4只10cm娃' },
];

export interface Spec {
  width: number;
  height: number;
  shape: 'circle' | 'rounded';
  kind?: 'doll';
}
export const DOLL_SPECS = [
  { name: '5-8cm 豆豆娃/指娃', width: 65, height: 80, shape: 'rounded', kind: 'doll' },
  { name: '10cm 棉花娃', width: 75, height: 105, shape: 'rounded', kind: 'doll' },
  { name: '15cm 棉花娃', width: 110, height: 155, shape: 'rounded', kind: 'doll' },
] as const satisfies readonly (Spec & { name: string })[];

export const SPECS: (Spec & { name: string })[] = [
  { name: '58 mm 圆形吧唧', width: 58, height: 58, shape: 'circle' },
  { name: '75 mm 圆形吧唧', width: 75, height: 75, shape: 'circle' },
  { name: '65 mm 圆形吧唧', width: 65, height: 65, shape: 'circle' },
  { name: '50 × 50 mm 方形吧唧', width: 50, height: 50, shape: 'rounded' },
  { name: '54 × 86 mm 拍立得 / 小卡', width: 54, height: 86, shape: 'rounded' },
  ...DOLL_SPECS,
];

export function sameSpec(a: Spec, b: Spec) {
  return a.width === b.width && a.height === b.height && a.shape === b.shape && a.kind === b.kind;
}

export const SWATCHES = [
  { id: 'ivory', name: '奶油白', color: '#f2ebdb' },
  { id: 'pink', name: '浅樱粉', color: '#e9d2d0' },
  { id: 'blue', name: '雾霾蓝', color: '#ccdce3' },
  { id: 'charcoal', name: '炭黑', color: '#45494c' },
  { id: 'mesh', name: '格纹网布', color: '#e4dcc8' },
];

interface SurfaceGradient {
  angle: number;
  stops: readonly string[];
}

export const TEXTURE_SWATCHES: { id: string; name: string; gradient: SurfaceGradient }[] = [
  { id: 'liquid-silver', name: '液态金属银', gradient: { angle: 135, stops: ['#D8DCE2', '#F4F6F9', '#BFC5CE', '#E8ECF1'] } },
  { id: 'champagne-gold', name: '香槟缎面金', gradient: { angle: 135, stops: ['#E8DCC4', '#F7F1E3', '#D9C5A3'] } },
  { id: 'pearl-white', name: '珠光奶油白', gradient: { angle: 145, stops: ['#FAF8F5', '#FFFFFF', '#EFECE6'] } },
  { id: 'soft-holographic', name: '柔和镭射幻彩', gradient: { angle: 125, stops: ['#F2E2EC', '#E2EDF8', '#EAE2F8', '#E2F4F0'] } },
];

export function gradientCss({ angle, stops }: SurfaceGradient) {
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}

export interface Art {
  id: string;
  name: string;
  url: string;
  color?: string;
  spec?: Spec;
}

export const SAMPLE_ART: Art[] = [
  { id: 'sage', name: '森雾', url: '/art/sage.webp', color: '#9ca88c' },
  { id: 'rose', name: '蔷薇', url: '/art/rose.webp', color: '#cc9d9f' },
  { id: 'lavender', name: '暮紫', url: '/art/lavender.webp', color: '#b2a3bc' },
  { id: 'honey', name: '暖茶', url: '/art/honey.webp', color: '#d4ad72' },
];

export interface Piece extends Spec {
  id: string;
  artId: string;
  x: number;
  y: number;
  angle: number;
}

export interface BoardState {
  presetId: string;
  width: number;
  height: number;
  swatch: string;
  customColor: string;
  background: string | null;
  grid: boolean;
  safe: boolean;
  pieces: Piece[];
}

export const initialBoard: BoardState = {
  presetId: BAG_PRESETS[0].id,
  width: BAG_PRESETS[0].widthMm,
  height: BAG_PRESETS[0].heightMm,
  swatch: 'ivory',
  customColor: '#C8A2C8',
  background: null,
  grid: true,
  safe: true,
  pieces: [
    ['sage', 'rose', 'lavender', 'honey'],
    ['lavender', 'honey', 'sage', 'rose'],
    ['rose', 'sage', 'honey', 'lavender'],
  ].flatMap((row, y) => row.map((artId, x) => ({
    ...SPECS[0], id: `sample-${x}-${y}`, artId, x: 45 + 62 * x, y: 41 + 58 * y, angle: 0,
  }))),
};

export function boardSurface(board: BoardState) {
  const gradient = TEXTURE_SWATCHES.find(({ id }) => id === board.swatch)?.gradient;
  const color = board.swatch === 'custom'
    ? board.customColor
    : gradient?.stops[0] ?? SWATCHES.find(({ id }) => id === board.swatch)?.color ?? SWATCHES[0].color;
  return { color, gradient };
}

export function safeBounds(board: BoardState) {
  const preset = BAG_PRESETS.find(({ id }) => id === board.presetId);
  const width = preset?.boardWidthMm ?? board.width - 20;
  const height = preset?.boardHeightMm ?? board.height - 20;
  return { width, height, left: (board.width - width) / 2, top: (board.height - height) / 2 };
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function pieceExtents(piece: Piece) {
  const rad = piece.angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const w = piece.width / 2;
  const h = piece.height / 2;
  return piece.shape === 'circle'
    ? { x: Math.hypot(w * cos, h * sin), y: Math.hypot(w * sin, h * cos) }
    : { x: w * cos + h * sin, y: w * sin + h * cos };
}

export function keepVisible(piece: Piece, board: BoardState): Piece {
  const size = pieceExtents(piece);
  const dx = Math.min(size.x, board.width / 2);
  const dy = Math.min(size.y, board.height / 2);
  return { ...piece, x: clamp(piece.x, dx, board.width - dx), y: clamp(piece.y, dy, board.height - dy) };
}

export function outsideSafe(piece: Piece, board: BoardState) {
  const { width, height, left, top } = safeBounds(board);
  const size = pieceExtents(piece);
  const tolerance = 0.01;
  return piece.x - size.x < left - tolerance || piece.x + size.x > left + width + tolerance
    || piece.y - size.y < top - tolerance || piece.y + size.y > top + height + tolerance;
}

export function describeSpec(spec: Spec) {
  if (spec.shape === 'circle') return `${spec.width} mm 圆形`;
  const dimensions = `${spec.width} × ${spec.height} mm`;
  const doll = spec.kind === 'doll' && SPECS.find((preset) => sameSpec(preset, spec));
  return doll ? `${doll.name} · ${dimensions}` : dimensions;
}

const idPrefix = crypto.getRandomValues(new Uint32Array(2)).join('-');
let nextId = 0;
export function makeId() {
  return `local-${idPrefix}-${++nextId}`;
}

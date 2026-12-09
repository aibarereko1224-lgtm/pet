import { BAG_PRESETS, DOLL_SPECS, SAMPLE_ART, SPECS, makeId } from './model';
import type { Art, BoardState, Spec } from './model';

export const DOLL_ART: Art[] = [
  { id: 'lace-bunny', name: '奶油蕾丝兔', url: '/art/lace-bunny.webp' },
  { id: 'sage-bear', name: '鼠尾草小熊', url: '/art/sage-bear.webp' },
  { id: 'lilac-cat', name: '雾紫小猫', url: '/art/lilac-cat.webp' },
];

interface TemplateItem {
  art: Art;
  spec: Spec;
  x: number;
  y: number;
}

export interface DollTemplate {
  name: string;
  label: string;
  presetId: string;
  swatch: string;
  items: TemplateItem[];
}

const [fingerDoll, mediumDoll, largeDoll] = DOLL_SPECS;
const [bunny, bear, cat] = DOLL_ART;
const [sage, rose, lavender] = SAMPLE_ART;
const badge = SPECS[0];

export const DOLL_TEMPLATES: DollTemplate[] = [
  {
    name: '蕾丝单娃',
    label: '15cm 娃 ×1 · 吧唧 ×2',
    presetId: 'vertical-lace',
    swatch: 'pearl-white',
    items: [
      { art: rose, spec: badge, x: 46, y: 44 },
      { art: lavender, spec: badge, x: 164, y: 44 },
      { art: bunny, spec: largeDoll, x: 105, y: 154 },
    ],
  },
  {
    name: '缎金双娃',
    label: '10cm 娃 ×2 · 吧唧 ×1',
    presetId: 'satin-bag',
    swatch: 'champagne-gold',
    items: [
      { art: sage, spec: badge, x: 157.5, y: 44 },
      { art: bear, spec: mediumDoll, x: 88, y: 111 },
      { art: bunny, spec: mediumDoll, x: 227, y: 111 },
    ],
  },
  {
    name: '幻彩三娃',
    label: '10cm 娃 ×2 · 指娃 ×1',
    presetId: 'moto-large',
    swatch: 'soft-holographic',
    items: [
      { art: bear, spec: mediumDoll, x: 76, y: 89 },
      { art: bunny, spec: fingerDoll, x: 170, y: 101.5 },
      { art: cat, spec: mediumDoll, x: 264, y: 89 },
    ],
  },
];

export function dollTemplateBoard(template: DollTemplate): Partial<BoardState> {
  const preset = BAG_PRESETS.find((item) => item.id === template.presetId)!;
  return {
    presetId: preset.id,
    width: preset.widthMm,
    height: preset.heightMm,
    swatch: template.swatch,
    background: null,
    pieces: template.items.map(({ art, spec, x, y }) => ({ ...spec, id: makeId(), artId: art.id, x, y, angle: 0 })),
  };
}

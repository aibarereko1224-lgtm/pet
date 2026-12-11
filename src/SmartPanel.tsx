import { useState } from 'react';
import { Check, FlipHorizontal2, Grid3X3, Grip, Trash2 } from 'lucide-react';
import { DOLL_TEMPLATES } from './dollTemplates';
import type { DollTemplate } from './dollTemplates';
import { describeSpec, gradientCss, TEXTURE_SWATCHES } from './model';
import { SpecControls } from './Panels';
import type { Art, Spec } from './model';
import type { FillMode, FillOrder } from './layout';

export function SmartPanel({ art, selectedArt, spec, setSpec, onSelectionChange, onFill, onMirror, onClear, onTemplate, hasPieces }: {
  art: Art[];
  selectedArt: Art[];
  spec: Spec;
  setSpec: (spec: Spec) => void;
  onSelectionChange: (ids: string[]) => void;
  onFill: (mode: FillMode, spacing: number, order: FillOrder) => void;
  onMirror: () => void;
  onClear: () => void;
  onTemplate: (template: DollTemplate) => void;
  hasPieces: boolean;
}) {
  const [spacing, setSpacing] = useState(0);
  const [order, setOrder] = useState<FillOrder>('sequential');
  const selectedIds = selectedArt.map(({ id }) => id);
  const selection = new Set(selectedIds);
  const unselectedIds = art.filter(({ id }) => !selection.has(id)).map(({ id }) => id);
  const boundSpec = selectedArt.length === 1 ? selectedArt[0].spec : undefined;

  function toggleArt(id: string) {
    onSelectionChange(selection.has(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  }

  return (
    <div className="panel-content">
      <section className="control-section">
        <h3>自动铺满</h3>
        <div className="fill-art-header">
          <span>铺满素材</span><output>已选 {selectedArt.length} 张</output>
          <div className="fill-selection-actions">
            <button type="button" disabled={!unselectedIds.length} onClick={() => onSelectionChange([...selectedIds, ...unselectedIds])}>全选</button>
            <button type="button" disabled={!selectedIds.length} onClick={() => onSelectionChange([])}>清空</button>
          </div>
        </div>
        <div className="fill-art-grid" role="group" aria-label="铺满素材">
          {art.map((image) => (
            <button type="button" key={image.id} className="art-card fill-art-card" aria-pressed={selection.has(image.id)}
              title={image.name} onClick={() => toggleArt(image.id)}>
              <span className="art-thumb" style={{ backgroundColor: image.color }}>
                <img src={image.url} alt="" loading="lazy" draggable={false} />
              </span>
              <span className="art-name">{image.name}</span>
              {selection.has(image.id) && <span className="fill-art-check" aria-hidden="true"><Check size={11} strokeWidth={3} /></span>}
            </button>
          ))}
        </div>
        {selectedArt.length > 1 && <div className="fill-order" role="group" aria-label="混排方式">
          <button type="button" aria-pressed={order === 'sequential'} onClick={() => setOrder('sequential')}>顺序循环</button>
          <button type="button" aria-pressed={order === 'random'} onClick={() => setOrder('random')}>随机混排</button>
        </div>}
        {boundSpec && <p className="help-text">素材已绑定 {describeSpec(boundSpec)}</p>}
        {selectedArt.some((image) => !image.spec) && <SpecControls spec={spec} setSpec={setSpec} />}
        <label className="spacing">
          <span>间距 <output>{spacing > 0 ? '+' : ''}{spacing} mm</output></span>
          <input type="range" min={-5} max={10} value={spacing} onChange={(event) => setSpacing(Number(event.target.value))} />
        </label>
        <div className="layout-actions">
          <button type="button" disabled={!selectedIds.length} onClick={() => onFill('matrix', spacing, order)}><Grid3X3 size={17} />矩阵铺满</button>
          <button type="button" disabled={!selectedIds.length} onClick={() => onFill('honeycomb', spacing, order)}><Grip size={17} />蜂窝错位铺满</button>
        </div>
        <p className="help-text">在安全扎板区内重新排布，可撤销。</p>
      </section>
      <section className="control-section">
        <h3>棉花娃模板</h3>
        <div className="doll-templates">{DOLL_TEMPLATES.map((template) => {
          const swatch = TEXTURE_SWATCHES.find(({ id }) => id === template.swatch);
          return <button key={template.name} type="button" className="doll-template"
            aria-label={`套用${template.name}`} onClick={() => onTemplate(template)}>
            <span className="doll-template-thumb" style={{ backgroundImage: swatch && gradientCss(swatch.gradient) }}>
              {template.items.filter(({ spec }) => spec.kind === 'doll').map(({ art }) => (
                <img key={art.id} src={art.url} alt="" draggable={false} />
              ))}
            </span>
            <span><strong>{template.name}</strong><small>{template.label}</small></span>
          </button>;
        })}</div>
      </section>
      <section className="control-section layout-actions">
        <button onClick={onMirror} disabled={!hasPieces}><FlipHorizontal2 size={17} />水平镜像对称</button>
        <button className="danger-action" onClick={onClear} disabled={!hasPieces}><Trash2 size={17} />清空画布</button>
      </section>
    </div>
  );
}

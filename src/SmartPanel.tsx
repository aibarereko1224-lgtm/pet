import { useState } from 'react';
import { ChevronDown, FlipHorizontal2, Grid3X3, Grip, Trash2 } from 'lucide-react';
import { DOLL_TEMPLATES } from './dollTemplates';
import type { DollTemplate } from './dollTemplates';
import { describeSpec, gradientCss, TEXTURE_SWATCHES } from './model';
import { SpecControls } from './Panels';
import type { Art, Spec } from './model';
import type { FillMode } from './layout';

export function SmartPanel({ art, active, spec, setSpec, onPick, onFill, onMirror, onClear, onTemplate, hasPieces }: {
  art: Art[];
  active: string;
  spec: Spec;
  setSpec: (spec: Spec) => void;
  onPick: (id: string) => void;
  onFill: (mode: FillMode, spacing: number) => void;
  onMirror: () => void;
  onClear: () => void;
  onTemplate: (template: DollTemplate) => void;
  hasPieces: boolean;
}) {
  const [spacing, setSpacing] = useState(0);
  const boundSpec = art.find((image) => image.id === active)?.spec;
  return (
    <div className="panel-content">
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
      <section className="control-section">
        <h3>自动铺满</h3>
        <label className="field-label">铺满素材
          <span className="select-field"><select value={active} onChange={(event) => onPick(event.target.value)}>
            {art.map((image) => <option value={image.id} key={image.id}>{image.name}</option>)}
          </select><ChevronDown size={14} /></span>
        </label>
        {boundSpec
          ? <p className="help-text">素材已绑定 {describeSpec(boundSpec)}</p>
          : <SpecControls spec={spec} setSpec={setSpec} />}
        <label className="spacing">
          <span>间距 <output>{spacing > 0 ? '+' : ''}{spacing} mm</output></span>
          <input type="range" min={-5} max={10} value={spacing} onChange={(event) => setSpacing(Number(event.target.value))} />
        </label>
        <div className="layout-actions">
          <button onClick={() => onFill('matrix', spacing)}><Grid3X3 size={17} />矩阵铺满</button>
          <button onClick={() => onFill('honeycomb', spacing)}><Grip size={17} />蜂窝错位铺满</button>
        </div>
        <p className="help-text">在安全扎板区内重新排布，可撤销。</p>
      </section>
      <section className="control-section layout-actions">
        <button onClick={onMirror} disabled={!hasPieces}><FlipHorizontal2 size={17} />水平镜像对称</button>
        <button className="danger-action" onClick={onClear} disabled={!hasPieces}><Trash2 size={17} />清空画布</button>
      </section>
    </div>
  );
}

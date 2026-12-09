import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, ImagePlus, Info, Layers3, Pipette, Plus, Ruler, ScanLine, ShieldCheck, Upload, X } from 'lucide-react';
import { BAG_PRESETS, describeSpec, gradientCss, safeBounds, sameSpec, SPECS, SWATCHES, TEXTURE_SWATCHES } from './model';
import type { Art, BoardState, Spec } from './model';

export function NumberField({ value, label, min, max, onChange, unit = 'mm', live = false }: {
  value: number; label: string; min: number; max: number; onChange: (value: number) => void; unit?: string; live?: boolean;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <label className="number-field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" min={min} max={max} value={draft ?? value}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          const number = Number(next);
          if (live && next && Number.isInteger(number) && number >= min && number <= max && number !== value) onChange(number);
        }}
        onBlur={() => {
          const parsed = Number(draft);
          if (draft?.trim() && Number.isFinite(parsed)) {
            const next = Math.min(max, Math.max(min, Math.round(parsed)));
            if (next !== value) onChange(next);
          }
          setDraft(undefined);
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      {unit && <small>{unit}</small>}
    </label>
  );
}

function Toggle({ children, checked, onChange }: { children: ReactNode; checked: boolean; onChange: () => void }) {
  return <label className="toggle-row"><span>{children}</span><input type="checkbox" checked={checked} onChange={onChange} /><i /></label>;
}

export function ImageUpload({ label, multiple, onFiles, compact = false }: {
  label: string; multiple?: boolean; compact?: boolean; onFiles: (files: File[]) => void;
}) {
  const id = useId();
  return (
    <label className={`upload ${compact ? 'upload-compact' : ''}`} htmlFor={id}>
      {compact ? <ImagePlus size={16} /> : <span className="upload-icon"><Upload size={17} /></span>}
      <span>{label}{!compact && <small>JPG / PNG / WebP</small>}</span>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple}
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }} />
    </label>
  );
}

function BoardAppearance({ board, onUpdate, onBackground }: {
  board: BoardState;
  onUpdate: (settings: Partial<BoardState>) => void;
  onBackground: (files: File[]) => void;
}) {
  const [hexDraft, setHexDraft] = useState<string>();
  const [invalidHex, setInvalidHex] = useState(false);
  const hexErrorId = useId();
  const isCustom = board.swatch === 'custom' && !board.background;

  function applyColor(color: string) {
    const hex = color.toUpperCase();
    if (!isCustom || hex !== board.customColor) {
      onUpdate({ swatch: 'custom', customColor: hex, background: null });
    }
  }

  function finishHex() {
    if (hexDraft === undefined) return;
    const digits = hexDraft.trim().replace(/^#/, '');
    if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(digits)) {
      setInvalidHex(true);
      return;
    }
    const full = digits.length === 3 ? [...digits].map((digit) => digit.repeat(2)).join('') : digits;
    applyColor(`#${full}`);
    setHexDraft(undefined);
    setInvalidHex(false);
  }

  return (
    <section className="control-section">
      <h3>底板外观</h3>
      <div className="swatches">
        {SWATCHES.map((swatch) => (
          <button key={swatch.id} className={`swatch swatch-${swatch.id}`}
            title={swatch.name} aria-label={swatch.name} aria-pressed={board.swatch === swatch.id && !board.background}
            style={{ backgroundColor: swatch.color }}
            onClick={() => onUpdate({ swatch: swatch.id, background: null })} />
        ))}
        <label className="swatch custom-swatch" data-active={isCustom} title="自定义"
          style={{ backgroundColor: board.customColor }}>
          <Pipette size={14} aria-hidden="true" />
          <input type="color" aria-label="自定义纯色" value={board.customColor.toLowerCase()}
            onClick={() => applyColor(board.customColor)}
            onChange={(event) => {
              setHexDraft(undefined);
              setInvalidHex(false);
              applyColor(event.target.value);
            }} />
        </label>
      </div>
      <label className="hex-field">
        <span>自定义 Hex</span>
        <input type="text" value={hexDraft ?? board.customColor} aria-invalid={invalidHex}
          aria-describedby={invalidHex ? hexErrorId : undefined}
          autoComplete="off" autoCapitalize="characters" spellCheck={false}
          onChange={(event) => {
            const next = event.target.value;
            setHexDraft(next);
            setInvalidHex(false);
            const digits = next.trim().replace(/^#/, '');
            if (/^[\da-f]{6}$/i.test(digits)) applyColor(`#${digits}`);
          }}
          onBlur={finishHex}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            if (hexDraft === undefined) applyColor(board.customColor);
            event.currentTarget.blur();
          }} />
      </label>
      {invalidHex && <p className="hex-error" id={hexErrorId}>请输入有效的 Hex 色值，如 #C8A2C8。</p>}
      <h4 className="texture-heading" id={`${hexErrorId}-textures`}>特殊质感色</h4>
      <div className="texture-swatches" role="group" aria-labelledby={`${hexErrorId}-textures`}>
        {TEXTURE_SWATCHES.map(({ id, name, gradient }) => (
          <button key={id} className="texture-swatch" aria-pressed={board.swatch === id && !board.background}
            onClick={() => onUpdate({ swatch: id, background: null })}>
            <span className="swatch" style={{ backgroundImage: gradientCss(gradient) }} />
            {name}
          </button>
        ))}
      </div>
      <div className="background-upload">
        <ImageUpload label={board.background ? '更换底板图' : '上传底板图'} onFiles={onBackground} compact />
        {board.background && <button className="icon-button" aria-label="移除底板图" onClick={() => onUpdate({ background: null })}><X size={16} /></button>}
      </div>
    </section>
  );
}

export function BagPanel({ board, onPreset, onDimension, onUpdate, onBackground }: {
  board: BoardState;
  onPreset: (id: string) => void;
  onDimension: (axis: 'width' | 'height', value: number) => void;
  onUpdate: (settings: Partial<BoardState>) => void;
  onBackground: (files: File[]) => void;
}) {
  const preset = BAG_PRESETS.find(({ id }) => id === board.presetId);
  const area = safeBounds(board);
  const categories = [...new Set(BAG_PRESETS.map(({ category }) => category))];

  return (
    <div className="panel-content">
      <section className="control-section">
        <h3>包型与尺寸</h3>
        <label className="field-label">热门包型
          <span className="select-field"><select value={board.presetId} onChange={(event) => onPreset(event.target.value)}>
            {categories.map((category) => <optgroup label={category} key={category}>
              {BAG_PRESETS.filter((item) => item.category === category).map((item) =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>)}
            <option value="custom">自定义尺寸</option>
          </select><ChevronDown size={14} /></span>
        </label>
        <div className="two-fields">
          <NumberField label="宽" value={board.width} min={100} max={600} onChange={(value) => onDimension('width', value)} />
          <NumberField label="高" value={board.height} min={100} max={600} onChange={(value) => onDimension('height', value)} />
        </div>
        {preset && <p className="preset-tip"><Info size={13} />{preset.tip}</p>}
      </section>
      <BoardAppearance board={board} onUpdate={onUpdate} onBackground={onBackground} />
      <section className="control-section options">
        <Toggle checked={board.grid} onChange={() => onUpdate({ grid: !board.grid })}>
          <Ruler size={16} />10 mm 参考网格
        </Toggle>
        <Toggle checked={board.safe} onChange={() => onUpdate({ safe: !board.safe })}>
          <ShieldCheck size={16} />显示安全扎板区
        </Toggle>
        <div className="safe-card">
          <span><i />建议扎板尺寸</span>
          <strong>{area.width} × {area.height} <small>mm</small></strong>
          <p>沿虚线内排版，给包边留出余量。</p>
        </div>
        <p className="preset-disclaimer">* 预设尺寸为常见包型大致参考，定制手作痛板请以实物测量为准</p>
      </section>
    </div>
  );
}

export function SpecControls({ spec, setSpec }: { spec: Spec; setSpec: (spec: Spec) => void }) {
  const [custom, setCustom] = useState(false);
  const selected = SPECS.findIndex((preset) => sameSpec(preset, spec));
  return (
    <>
      <label className="field-label">添加规格
        <span className="select-field"><select value={custom || selected === -1 ? 'custom' : String(selected)}
          onChange={(event) => {
            const isCustom = event.target.value === 'custom';
            setCustom(isCustom);
            if (isCustom && spec.kind === 'doll') {
              setSpec({ width: spec.width, height: spec.height, shape: spec.shape });
            }
            if (!isCustom) setSpec(SPECS[Number(event.target.value)]);
          }}>
          {SPECS.map((preset, index) => <option key={preset.name} value={index}>
            {preset.kind === 'doll' ? describeSpec(preset) : preset.name}
          </option>)}
          <option value="custom">自定义规格</option>
        </select><ChevronDown size={14} /></span>
      </label>
      {(custom || selected === -1) && (
        <>
          <label className="field-label">形状
            <span className="select-field"><select value={spec.shape} onChange={(event) => {
              const shape = event.target.value as Spec['shape'];
              setSpec({ ...spec, shape, height: shape === 'circle' ? spec.width : spec.height });
            }}><option value="circle">圆形</option><option value="rounded">圆角矩形</option></select><ChevronDown size={14} /></span>
          </label>
          <div className="two-fields">
            <NumberField label={spec.shape === 'circle' ? '直径' : '宽'} value={spec.width} min={5} max={600}
              onChange={(width) => setSpec({ ...spec, width, height: spec.shape === 'circle' ? width : spec.height })} />
            {spec.shape === 'rounded' && <NumberField label="高" value={spec.height} min={5} max={600}
              onChange={(height) => setSpec({ ...spec, height })} />}
          </div>
        </>
      )}
    </>
  );
}

export function Gallery({ art, active, onAdd, onUpload, onBatchCrop }: {
  art: Art[]; active?: string; onAdd: (art: Art) => void; onUpload: (files: File[]) => void; onBatchCrop: () => void;
}) {
  return (
    <>
      <div className="gallery-upload-actions">
        <ImageUpload label="上传本地柄图" multiple onFiles={onUpload} />
        <button type="button" className="batch-crop-action" onClick={onBatchCrop}>
          <span className="upload-icon"><ScanLine size={17} /></span>一图批切吧唧
        </button>
      </div>
      <div className="gallery-heading"><h3>柄图库</h3><span>{art.length} 张</span></div>
      <div className="gallery-list">
        {art.map((image) => (
          <button key={image.id} className="art-card" title={image.spec ? `${image.name} · ${describeSpec(image.spec)}` : image.name} aria-label={`添加 ${image.name}`} aria-pressed={active === image.id} onClick={() => onAdd(image)}>
            <span className="art-thumb" style={{ backgroundColor: image.color }}>
              <img src={image.url} alt="" draggable={false} /><span className="add-art"><Plus size={15} /></span>
            </span>
            <span className="art-name">{image.name}</span>
            {image.spec && <small className="art-bound-spec">{image.spec.shape === 'circle' ? `${image.spec.width} mm` : `${image.spec.width}×${image.spec.height}`}</small>}
          </button>
        ))}
      </div>
    </>
  );
}

export interface TallyLine {
  key: string;
  art?: Art;
  spec: Spec;
  count: number;
}

export function Tally({ groups, total, summary = false }: { groups: TallyLine[]; total: number; summary?: boolean }) {
  return (
    <div className={summary ? 'tally summary' : 'tally'}>
      {summary && <div className="gallery-heading"><h3><Layers3 size={15} />食量速览</h3><span>{total} 件</span></div>}
      {groups.length === 0 && <p className="empty-tally">画布为空</p>}
      <ul>{groups.map(({ key, art, spec, count }) => (
        <li key={key}><span className="tally-thumb" style={{ backgroundColor: art?.color }}><img alt="" src={art?.url} /></span>
          <span className="tally-label"><strong>{art?.name ?? '谷子'}</strong><small>{describeSpec(spec)}</small></span>
          <strong className="tally-qty">× {count}</strong>
        </li>
      ))}</ul>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { Check, ChevronDown, Grid3X3, Minus, Plus, Scan, Scissors, X } from 'lucide-react';
import { Dialog } from './Dialogs';
import { ImageUpload } from './Panels';
import { clamp, describeSpec, makeId, SPECS } from './model';
import type { Spec } from './model';
import { cropToPng, freeRect, gridCells, maxFreeSize, moveCrop, resizeGridFrame } from './crop';
import type { CropGrid, CropRect, FreeCrop, ImageSize, Point, ResizeDirection } from './crop';

interface CropSource extends ImageSize {
  image: HTMLImageElement;
  url: string;
  name: string;
}

export interface CropBatch {
  name: string;
  spec: Spec;
  files: Blob[];
}

type CropMode = 'grid' | 'free';

type DragAction =
  | { type: 'resize'; frame: CropRect; direction: ResizeDirection; minimum: ImageSize }
  | { type: 'move-grid'; frame: CropRect }
  | { type: 'move-cell'; cell: ReturnType<typeof gridCells>[number]; frame: CropRect }
  | { type: 'toggle-cell'; id: string }
  | { type: 'move-free'; id: string; center: Point }
  | { type: 'add-free' };

interface Drag {
  pointer: number;
  client: Point;
  point: Point;
  action: DragAction;
  moved: boolean;
}

const initialGrid: CropGrid = {
  rows: 2, columns: 2, frame: { x: 0, y: 0, width: 0, height: 0 }, size: 90, offsets: {},
};

const gridHandles: { name: string; direction: ResizeDirection }[] = [
  { name: 'nw', direction: { x: -1, y: -1 } }, { name: 'n', direction: { x: 0, y: -1 } },
  { name: 'ne', direction: { x: 1, y: -1 } }, { name: 'e', direction: { x: 1, y: 0 } },
  { name: 'se', direction: { x: 1, y: 1 } }, { name: 's', direction: { x: 0, y: 1 } },
  { name: 'sw', direction: { x: -1, y: 1 } }, { name: 'w', direction: { x: -1, y: 0 } },
];

function GridCount({ label, value, onStep }: { label: string; value: number; onStep: (delta: number) => void }) {
  return (
    <div className="crop-stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-label={`减少${label}`} disabled={value <= 1} onClick={() => onStep(-1)}><Minus size={16} /></button>
      <output>{value}</output>
      <button type="button" aria-label={`增加${label}`} disabled={value >= 8} onClick={() => onStep(1)}><Plus size={16} /></button>
    </div>
  );
}

function rectStyle(rect: CropRect, container: ImageSize): CSSProperties {
  return {
    left: `${100 * rect.x / container.width}%`,
    top: `${100 * rect.y / container.height}%`,
    width: `${100 * rect.width / container.width}%`,
    height: `${100 * rect.height / container.height}%`,
  };
}

export function BatchCropModal({ onClose, onComplete }: {
  onClose: () => void;
  onComplete: (batch: CropBatch) => void;
}) {
  const [mode, setMode] = useState<CropMode>('grid');
  const [specIndex, setSpecIndex] = useState(0);
  const [source, setSource] = useState<CropSource>();
  const [grid, setGrid] = useState(initialGrid);
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set());
  const [selections, setSelections] = useState<FreeCrop[]>([]);
  const [selected, setSelected] = useState<string>();
  const [lastSize, setLastSize] = useState<number>();
  const [status, setStatus] = useState<'ready' | 'loading' | 'cropping'>('ready');
  const [error, setError] = useState('');
  const preview = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  const job = useRef(0);
  const spec = SPECS[specIndex];
  const cells = source && mode === 'grid' ? gridCells(grid, spec) : [];
  const selectionRects = source ? selections.map((selection) => ({ ...selection, rect: freeRect(selection, source, spec) })) : [];
  const active = selectionRects.find(({ id }) => id === selected);
  const maxSize = source ? maxFreeSize(source, spec) : 1;
  const minSize = Math.min(4, maxSize);
  const nextSize = clamp(lastSize ?? Math.round(maxSize / 3), minSize, maxSize);
  const activeSize = active ? Math.round(Math.max(active.rect.width, active.rect.height)) : nextSize;
  const regions = mode === 'grid'
    ? cells.filter(({ id }) => !skipped.has(id)).map(({ crop }) => crop)
    : selectionRects.map(({ rect }) => rect);

  useEffect(() => () => { job.current++; }, []);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);

  async function chooseSource(files: File[]) {
    const file = files[0];
    if (!file || status === 'cropping') return;
    const version = ++job.current;
    const url = URL.createObjectURL(file);
    setStatus('loading');
    setError('');
    const image = new Image();
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = reject;
        image.src = url;
      });
      if (version !== job.current) {
        URL.revokeObjectURL(url);
        return;
      }
      const { naturalWidth: width, naturalHeight: height } = image;
      const name = file.name.replace(/\.[^.]+$/, '') || '批切柄图';
      const next = { image, url, name, width, height };
      setSource(next);
      setGrid(({ rows, columns }) => ({
        ...initialGrid, rows, columns, frame: { x: width * 0.04, y: height * 0.04, width: width * 0.92, height: height * 0.92 },
      }));
      setSkipped(new Set());
      setSelections([]);
      setSelected(undefined);
      setLastSize(undefined);
      drag.current = undefined;
    } catch {
      URL.revokeObjectURL(url);
      if (version === job.current) setError('图片读取失败，请选择 JPG、PNG 或 WebP 格式的原图。');
    } finally {
      if (version === job.current) setStatus('ready');
    }
  }

  function changeGridCount(field: 'rows' | 'columns', delta: number) {
    setGrid((current) => ({ ...current, [field]: clamp(current[field] + delta, 1, 8) }));
  }

  function toggleCell(id: string) {
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function focusSelection(id: string) {
    const item = selectionRects.find((selection) => selection.id === id);
    if (!item) return;
    setSelected(id);
    setLastSize(Math.round(Math.max(item.rect.width, item.rect.height)));
  }

  function removeSelection(id: string) {
    setSelections((current) => current.filter((item) => item.id !== id));
    if (id === selected) setSelected(undefined);
  }

  function resizeSelection(id: string | undefined, size: number) {
    const adjusted = clamp(Math.round(size), minSize, maxSize);
    setLastSize(adjusted);
    if (id) {
      setSelected(id);
      setSelections((current) => current.map((item) => item.id === id ? { ...item, size: adjusted } : item));
    }
  }

  useEffect(() => {
    const element = preview.current;
    if (!element || mode !== 'free' || status !== 'ready') return;
    const wheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element)) return;
      const id = event.target.closest<HTMLElement>('[data-crop-id]')?.dataset.cropId ?? selected;
      const frame = selectionRects.find((item) => item.id === id);
      if (!frame) return;
      event.preventDefault();
      const size = Math.max(frame.rect.width, frame.rect.height);
      const step = clamp(event.deltaY * (event.deltaMode === 1 ? 16 : 1), -300, 300);
      resizeSelection(id, size * Math.exp(-step / 650));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  });

  function imagePoint(event: PointerEvent<HTMLDivElement>, image: ImageSize, rect: DOMRect): Point {
    return {
      x: (event.clientX - rect.left) * image.width / rect.width,
      y: (event.clientY - rect.top) * image.height / rect.height,
    };
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!source || status !== 'ready' || event.button !== 0 || drag.current || !(event.target instanceof Element)) return;
    const target = event.target;
    if (target.closest('.crop-remove')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const hit = target.closest<HTMLElement>('[data-crop-id]')?.dataset.cropId;
    let action: DragAction;
    if (mode === 'grid') {
      const handle = target.closest<HTMLElement>('[data-grid-handle]')?.dataset.gridHandle;
      const direction = gridHandles.find(({ name }) => name === handle)?.direction;
      const mark = target.closest<HTMLElement>('[data-cell-mark]')?.dataset.cellMark;
      const cell = cells.find(({ id }) => id === hit);
      if (direction) {
        action = { type: 'resize', frame: grid.frame, direction, minimum: {
          width: Math.min(grid.frame.width, 64 * source.width / rect.width),
          height: Math.min(grid.frame.height, 64 * source.height / rect.height),
        } };
      } else if (mark) {
        action = { type: 'toggle-cell', id: mark };
      } else if (cell) {
        action = { type: 'move-cell', cell, frame: grid.frame };
      } else if (target.closest('.crop-grid-frame')) {
        action = { type: 'move-grid', frame: grid.frame };
      } else {
        return;
      }
    } else {
      const selection = selectionRects.find(({ id }) => id === hit);
      if (selection) {
        focusSelection(selection.id);
        const { x, y, width, height } = selection.rect;
        action = { type: 'move-free', id: selection.id, center: { x: x + width / 2, y: y + height / 2 } };
      } else {
        action = { type: 'add-free' };
      }
    }
    drag.current = {
      pointer: event.pointerId, client: { x: event.clientX, y: event.clientY }, point: imagePoint(event, source, rect),
      action, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!source || !current || event.pointerId !== current.pointer) return;
    if (!current.moved && Math.hypot(event.clientX - current.client.x, event.clientY - current.client.y) <= 5) return;
    current.moved = true;
    const { action } = current;
    const point = imagePoint(event, source, event.currentTarget.getBoundingClientRect());
    const delta = { x: point.x - current.point.x, y: point.y - current.point.y };
    switch (action.type) {
      case 'resize': {
        const frame = resizeGridFrame(action.frame, source, delta, action.direction, action.minimum);
        setGrid((existing) => ({ ...existing, frame }));
        break;
      }
      case 'move-grid': {
        const frame = moveCrop(action.frame, { x: 0, y: 0, width: source.width, height: source.height }, delta);
        setGrid((existing) => ({ ...existing, frame }));
        break;
      }
      case 'move-cell': {
        const { id, bounds, crop } = action.cell;
        const rect = moveCrop(crop, action.frame, delta);
        const offset = {
          x: (rect.x + rect.width / 2 - bounds.x) / bounds.width - 0.5,
          y: (rect.y + rect.height / 2 - bounds.y) / bounds.height - 0.5,
        };
        setGrid((existing) => ({ ...existing, offsets: { ...existing.offsets, [id]: offset } }));
        break;
      }
      case 'move-free': {
        const center = { x: action.center.x + delta.x, y: action.center.y + delta.y };
        setSelections((existing) => existing.map((item) => {
          if (item.id !== action.id) return item;
          const rect = freeRect({ ...item, center }, source, spec);
          return { ...item, center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } };
        }));
        break;
      }
    }
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current;
    if (!source || !current || current.pointer !== event.pointerId) return;
    if (!cancelled) pointerMove(event);
    drag.current = undefined;
    if (cancelled || current.moved) return;
    if (current.action.type === 'toggle-cell') toggleCell(current.action.id);
    if (current.action.type === 'add-free') {
      const id = makeId();
      const item = { id, center: current.point, size: nextSize };
      const rect = freeRect(item, source, spec);
      setSelections((existing) => [...existing, { ...item, center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } }]);
      setSelected(id);
      setLastSize(nextSize);
    }
  }

  async function cropBatch() {
    if (!source || status !== 'ready' || !regions.length) return;
    const version = ++job.current;
    setError('');
    setStatus('cropping');
    try {
      const files: Blob[] = [];
      for (const region of regions) {
        files.push(await cropToPng(source.image, region, spec.shape));
        if (version !== job.current) return;
      }
      onComplete({ name: source.name, spec, files });
    } catch {
      if (version === job.current) {
        setStatus('ready');
        setError('裁剪失败，原图和选区仍在。请重试。');
      }
    }
  }

  const shapeClass = spec.shape === 'circle' ? ' crop-circle' : '';
  const gridSizeLabel = spec.shape === 'circle' ? '圆形大小' : '裁切框大小';

  return (
    <Dialog title="一图批切吧唧" onClose={onClose} className="crop-dialog">
      <div className="dialog-body crop-body">
        <fieldset className="crop-controls" disabled={status !== 'ready'}>
          <div className="crop-top">
            <ImageUpload label={source ? '更换原图' : '选择原图'} onFiles={(files) => void chooseSource(files)} compact />
            <label className="field-label">绑定谷子规格
              <span className="select-field">
                <select value={specIndex} onChange={(event) => setSpecIndex(Number(event.target.value))}>
                  {SPECS.map((item, index) => <option key={item.name} value={index}>
                    {item.kind === 'doll' ? describeSpec(item) : item.name}
                  </option>)}
                </select><ChevronDown size={14} />
              </span>
            </label>
          </div>
          <div className="crop-tabs" role="group" aria-label="裁切方式">
            <button type="button" aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}><Grid3X3 size={16} />官图网格切</button>
            <button type="button" aria-pressed={mode === 'free'} onClick={() => setMode('free')}><Scan size={16} />自由圈选切</button>
          </div>
          {mode === 'grid' ? (
            <div className="crop-grid-fields">
              <GridCount label="行数" value={grid.rows} onStep={(delta) => changeGridCount('rows', delta)} />
              <GridCount label="列数" value={grid.columns} onStep={(delta) => changeGridCount('columns', delta)} />
            </div>
          ) : (
            <label className="spacing crop-size">
              <span>{selected ? '裁切框大小' : '下一框大小'} <output>{source ? `${activeSize} px` : '—'}</output></span>
              <input type="range" aria-label="裁切框大小" min={minSize} max={maxSize} value={activeSize} disabled={!source}
                onChange={(event) => resizeSelection(selected, Number(event.target.value))} />
            </label>
          )}
        </fieldset>
        {source && (
          <>
            <div className="crop-preview" data-mode={mode}>
              <div className="crop-image" ref={preview}
                style={{ width: `min(${source.width}px, calc(var(--crop-preview-height) * ${source.width / source.height}))` }}
                onPointerDown={pointerDown} onPointerMove={pointerMove}
                onPointerUp={(event) => pointerEnd(event)} onPointerCancel={(event) => pointerEnd(event, true)}
                onLostPointerCapture={(event) => pointerEnd(event, true)}>
                <img src={source.url} width={source.width} height={source.height} alt="待裁切原图" draggable={false} />
                {mode === 'grid' ? (
                  <>
                    <div className="crop-grid-frame" style={rectStyle(grid.frame, source)} aria-hidden="true">
                      {gridHandles.map(({ name, direction }) => (
                        <span key={name} className="crop-grid-handle" data-grid-handle={name} data-x={direction.x} data-y={direction.y} />
                      ))}
                    </div>
                    {cells.map(({ id, row, column, bounds, crop }) => {
                      const included = !skipped.has(id);
                      return <div key={id} className="crop-grid-cell" data-included={included}>
                        <div className="crop-cell-bounds" style={rectStyle(bounds, source)}>
                          <button type="button" className="crop-cell-mark" data-cell-mark={id} aria-pressed={included}
                            aria-label={`裁切第 ${row + 1} 行第 ${column + 1} 列`} disabled={status !== 'ready'}
                            onClick={(event) => { if (event.detail === 0) toggleCell(id); }}>
                            {included ? <Check size={12} /> : <X size={12} />}
                          </button>
                        </div>
                        <div className={`crop-grid-crop crop-outline${shapeClass}`} data-crop-id={id} style={rectStyle(crop, source)} />
                      </div>;
                    })}
                  </>
                ) : selectionRects.map(({ id, rect }, index) => (
                  <div key={id} className="crop-selection" data-active={selected === id} style={rectStyle(rect, source)}>
                    <button type="button" className={`crop-free-frame crop-outline${shapeClass}`} data-crop-id={id}
                      aria-label={`选区 ${index + 1}`} aria-pressed={selected === id} disabled={status !== 'ready'}
                      onClick={(event) => { if (event.detail === 0) focusSelection(id); }} />
                    <button type="button" className="crop-remove" aria-label={`删除选区 ${index + 1}`}
                      disabled={status !== 'ready'} onClick={() => removeSelection(id)}><X size={14} /></button>
                  </div>
                ))}
              </div>
            </div>
            {mode === 'grid' && <label className="crop-grid-size">
              <span>{gridSizeLabel}</span>
              <input type="range" min={20} max={100} value={grid.size} disabled={status !== 'ready'}
                onChange={(event) => {
                  const size = Number(event.target.value);
                  setGrid((current) => ({ ...current, size }));
                }} />
            </label>}
          </>
        )}
        {error && <p className="dialog-error" role="alert">{error}</p>}
        <div className="crop-footer">
          {status === 'loading' && <small role="status">正在读取原图…</small>}
          <button type="button" className="primary" disabled={status !== 'ready' || !regions.length} onClick={() => void cropBatch()}>
            <Scissors size={16} />{status === 'cropping' ? '正在裁切…' : `裁切并加入柄图库（${regions.length}）`}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

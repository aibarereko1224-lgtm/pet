import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { ChevronDown, Grid3X3, Scan, Scissors, X } from 'lucide-react';
import { Dialog } from './Dialogs';
import { ImageUpload, NumberField } from './Panels';
import { clamp, describeSpec, makeId, SPECS } from './model';
import type { Spec } from './model';
import { cropToPng, fitGrid, freeRect, gridCells, gridLimits, maxFreeSize } from './crop';
import type { CropGrid, CropRect, FreeCrop, ImageSize, Point } from './crop';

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

interface Drag {
  pointer: number;
  client: Point;
  point: Point;
  origin: Point;
  target?: string;
  moved: boolean;
}

const initialGrid: CropGrid = {
  rows: 2, columns: 2, margin: 0, rowGap: 0, columnGap: 0, offset: { x: 0, y: 0 },
};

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
  const cells = source ? gridCells(source, grid, spec) : [];
  const selectionRects = source ? selections.map((selection) => ({ ...selection, rect: freeRect(selection, source, spec) })) : [];
  const active = selectionRects.find(({ id }) => id === selected);
  const maxSize = source ? maxFreeSize(source, spec) : 1;
  const minSize = Math.min(4, maxSize);
  const nextSize = clamp(lastSize ?? Math.round(maxSize / 3), minSize, maxSize);
  const activeSize = active ? Math.round(Math.max(active.rect.width, active.rect.height)) : nextSize;
  const regions = mode === 'grid'
    ? cells.filter(({ row, column }) => !skipped.has(`${row}:${column}`)).map(({ crop }) => crop)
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
      setGrid((current) => fitGrid(next, {
        ...current, margin: Math.round(Math.min(width, height) * 0.025), rowGap: 0, columnGap: 0, offset: { x: 0, y: 0 },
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

  function updateGrid(fields: Partial<CropGrid>) {
    if (source) setGrid((current) => fitGrid(source, { ...current, ...fields }));
    else setGrid((current) => ({ ...current, ...fields }));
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

  function imagePoint(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * source!.width / rect.width,
      y: (event.clientY - rect.top) * source!.height / rect.height,
    };
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!source || status !== 'ready' || event.button !== 0 || drag.current || !(event.target instanceof Element)) return;
    if (event.target.closest('.crop-remove')) return;
    const hit = event.target.closest<HTMLElement>('[data-crop-id]')?.dataset.cropId;
    const previous = selectionRects.find((item) => item.id === hit)?.rect;
    if (mode === 'free' && hit) focusSelection(hit);
    drag.current = {
      pointer: event.pointerId, client: { x: event.clientX, y: event.clientY }, point: imagePoint(event),
      origin: previous ? { x: previous.x + previous.width / 2, y: previous.y + previous.height / 2 } : grid.offset,
      target: hit, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!source || !current || event.pointerId !== current.pointer) return;
    if (!current.moved && Math.hypot(event.clientX - current.client.x, event.clientY - current.client.y) < 5) return;
    current.moved = true;
    const nextPoint = imagePoint(event);
    const position = { x: current.origin.x + nextPoint.x - current.point.x, y: current.origin.y + nextPoint.y - current.point.y };
    if (mode === 'grid') {
      updateGrid({ offset: position });
    } else if (current.target) {
      setSelections((existing) => existing.map((item) => {
        if (item.id !== current.target) return item;
        const rect = freeRect({ ...item, center: position }, source, spec);
        return { ...item, center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } };
      }));
    }
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = undefined;
    if (cancelled || current.moved) return;
    if (mode === 'grid' && current.target) toggleCell(current.target);
    if (mode === 'free' && !current.target) {
      const id = makeId();
      const item = { id, center: current.point, size: nextSize };
      const rect = freeRect(item, source!, spec);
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

  const limits = source ? gridLimits(source, grid) : undefined;
  const shapeClass = spec.shape === 'circle' ? ' crop-circle' : '';

  return (
    <Dialog title="一图批切吧唧" onClose={onClose} className="crop-dialog">
      <div className="dialog-body crop-body">
        <fieldset className="crop-controls" disabled={status !== 'ready'}>
          <div className="crop-top">
            <div className="crop-source-field">
              <ImageUpload label={source ? '更换原图' : '选择原图'} onFiles={(files) => void chooseSource(files)} compact />
              {source && <small title={source.name}>{source.name} · {source.width} × {source.height} px</small>}
            </div>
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
              <NumberField live label="行数" unit="" value={grid.rows} min={1} max={8} onChange={(rows) => updateGrid({ rows })} />
              <NumberField live label="列数" unit="" value={grid.columns} min={1} max={8} onChange={(columns) => updateGrid({ columns })} />
              <NumberField live label="外边距" unit="px" value={grid.margin} min={0} max={limits?.margin ?? 0} onChange={(margin) => updateGrid({ margin })} />
              <NumberField live label="行间距" unit="px" value={grid.rowGap} min={0} max={limits?.rowGap ?? 0} onChange={(rowGap) => updateGrid({ rowGap })} />
              <NumberField live label="列间距" unit="px" value={grid.columnGap} min={0} max={limits?.columnGap ?? 0} onChange={(columnGap) => updateGrid({ columnGap })} />
            </div>
          ) : (
            <label className="spacing crop-size">
              <span>{selected ? '裁切框大小' : '下一框大小'} <output>{source ? `${activeSize} px` : '—'}</output></span>
              <input type="range" aria-label="裁切框大小" min={minSize} max={maxSize} value={activeSize} disabled={!source}
                onChange={(event) => resizeSelection(selected, Number(event.target.value))} />
            </label>
          )}
        </fieldset>
        {source ? (
          <>
            <p className="crop-instructions">{mode === 'grid'
              ? '拖动可平移整组网格，外边距决定可移动范围。点按格子可跳过或恢复裁切。'
              : '点按原图添加选区，拖动移动，用滑块或滚轮调整大小。新选区会沿用上次大小。'}</p>
            <div className="crop-preview">
              <div className="crop-image" ref={preview} style={{ width: Math.min(source.width, 440 * source.width / source.height) }}
                onPointerDown={pointerDown} onPointerMove={pointerMove}
                onPointerUp={(event) => pointerEnd(event)} onPointerCancel={(event) => pointerEnd(event, true)}
                onLostPointerCapture={(event) => pointerEnd(event, true)}>
                <img src={source.url} width={source.width} height={source.height} alt="待裁切原图" draggable={false} />
                {mode === 'grid' ? cells.map(({ row, column, bounds, crop }) => {
                  const id = `${row}:${column}`;
                  const included = !skipped.has(id);
                  const withinCell = { ...crop, x: crop.x - bounds.x, y: crop.y - bounds.y };
                  return <button type="button" key={id} className="crop-cell" data-crop-id={id} style={rectStyle(bounds, source)}
                    disabled={status !== 'ready'} aria-label={`第 ${row + 1} 行第 ${column + 1} 列`} aria-pressed={included}
                    onClick={(event) => { if (event.detail === 0) toggleCell(id); }}>
                    <span className={`crop-outline${shapeClass}`} style={rectStyle(withinCell, bounds)} />
                    <span className="crop-cell-mark" aria-hidden="true">{included ? '✓' : '×'}</span>
                  </button>;
                }) : selectionRects.map(({ id, rect }, index) => (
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
          </>
        ) : <div className="crop-empty"><Scan size={23} />选择一张合集图或实物合照开始裁切</div>}
        {error && <p className="dialog-error" role="alert">{error}</p>}
        <div className="crop-footer">
          <small>{status === 'loading' ? '正在读取原图…' : '图片仅在当前浏览器处理'}</small>
          <button type="button" className="primary" disabled={status !== 'ready' || !regions.length} onClick={() => void cropBatch()}>
            <Scissors size={16} />{status === 'cropping' ? '正在批量裁切…' : `一键切出并加入柄图库 (${regions.length}个)`}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

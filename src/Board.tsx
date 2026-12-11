import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, PointerEvent, ReactNode, Ref, SetStateAction } from 'react';
import { Copy, FolderOpen, Layers, Minus, Plus, RotateCcw, RotateCw, Save, Scan, Trash2 } from 'lucide-react';
import { boardSurface, clamp, describeSpec, gradientCss, keepVisible, safeBounds } from './model';
import type { Art, BoardState, Piece } from './model';

interface BoardArtworkProps {
  board: BoardState;
  art: Art[];
  scale: number;
  selected?: string;
  guides?: { x: boolean; y: boolean };
  onGrab?: (event: PointerEvent<HTMLButtonElement>, piece: Piece) => void;
  onSelect?: (id: string) => void;
}

export function BoardArtwork({ board, art, scale, selected, guides, onGrab, onSelect }: BoardArtworkProps) {
  const area = safeBounds(board);
  const { color, gradient } = boardSurface(board);
  const style = {
    width: board.width * scale,
    height: board.height * scale,
    backgroundColor: color,
    backgroundImage: gradient ? gradientCss(gradient) : undefined,
    '--grid-size': `${10 * scale}px`,
    '--finish-size': `${Math.max(1, scale)}px`,
  } as CSSProperties;

  return (
    <div className={`board-artwork swatch-${board.swatch}`} style={style}>
      {board.background && <img className="board-image" src={board.background} alt="" draggable={false} />}
      {board.grid && <span className="board-grid" />}
      {board.safe && (
        <span className="safe-outline" style={{
          left: area.left * scale, top: area.top * scale, width: area.width * scale, height: area.height * scale,
        }} />
      )}
      {board.pieces.map((piece) => {
        const image = art.find(({ id }) => id === piece.artId);
        const pieceStyle: CSSProperties = {
          left: piece.x * scale,
          top: piece.y * scale,
          width: piece.width * scale,
          height: piece.height * scale,
          transform: `translate(-50%, -50%) rotate(${piece.angle}deg)`,
          backgroundColor: piece.kind === 'doll' ? undefined : image?.color,
        };
        const styleClass = piece.kind === 'doll' ? ' piece-doll' : '';
        const className = `piece piece-${piece.shape}${styleClass}${selected === piece.id ? ' chosen' : ''}`;
        const content = image && <img src={image.url} alt="" draggable={false} />;
        return onGrab ? (
          <button type="button" key={piece.id} className={className} style={pieceStyle}
            aria-label={`${image?.name ?? '谷子'} · ${piece.kind === 'doll' ? describeSpec(piece) : `${piece.width} mm`}`}
            aria-pressed={selected === piece.id}
            onPointerDown={(event) => onGrab(event, piece)}
            onClick={(event) => { if (event.detail === 0) onSelect?.(piece.id); }}>
            {content}
          </button>
        ) : <span key={piece.id} className={className} style={pieceStyle}>{content}</span>;
      })}
      {guides?.x && <span className="snap-guide vertical" />}
      {guides?.y && <span className="snap-guide horizontal" />}
    </div>
  );
}

interface StageProps {
  board: BoardState;
  art: Art[];
  selected?: Piece;
  zoom: number;
  stageRef: Ref<HTMLElement>;
  onZoom: Dispatch<SetStateAction<number>>;
  onSave: () => void;
  onOpenLibrary: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (id?: string) => void;
  onMove: (piece: Piece) => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicate: () => void;
  onRotate: () => void;
  onRaise: () => void;
  onDelete: () => void;
}

interface Gesture {
  initial: Piece;
  clientX: number;
  clientY: number;
  pointer: number;
}

function IconButton({ label, children, onClick, disabled }: {
  label: string; children: ReactNode; onClick: () => void; disabled?: boolean;
}) {
  return <button type="button" className="icon-button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>{children}</button>;
}

function Ruler({ length, scale, vertical = false }: { length: number; scale: number; vertical?: boolean }) {
  return (
    <div className={`ruler ${vertical ? 'ruler-y' : 'ruler-x'}`} aria-hidden="true"
      style={{ [vertical ? 'height' : 'width']: length * scale }}>
      {Array.from({ length: Math.floor(length / 10) + 1 }, (_, index) => {
        const value = index * 10;
        const major = value % 50 === 0;
        return <span className={major ? 'tick major' : 'tick'} key={value}
          style={{ [vertical ? 'top' : 'left']: value * scale }}>
          {major && <small>{value}</small>}
        </span>;
      })}
    </div>
  );
}

export function Stage(props: StageProps) {
  const { board, art, selected, zoom, onZoom, onSelect, onMove } = props;
  const viewport = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState({ width: 500, height: 420 });
  const [preview, setPreview] = useState<Piece>();
  const previewRef = useRef<Piece>();
  const [guides, setGuides] = useState<{ x: boolean; y: boolean }>();
  const drag = useRef<Gesture>();
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number }>();
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number }>();
  const fit = Math.min(Math.max(1, available.width - 76) / board.width,
    Math.max(1, available.height - 116) / board.height, 2.45);
  const scale = fit * zoom;
  const shownBoard = preview ? { ...board, pieces: board.pieces.map((piece) => piece.id === preview.id ? preview : piece) } : board;

  useLayoutEffect(() => {
    const element = viewport.current!;
    const measure = () => setAvailable({ width: element.clientWidth, height: element.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = viewport.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      onZoom((current) => clamp(current * Math.exp(-event.deltaY * 0.002), 0.5, 3));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [onZoom]);

  function clearDrag() {
    drag.current = undefined;
    previewRef.current = undefined;
    setPreview(undefined);
    setGuides(undefined);
  }

  function grab(event: PointerEvent<HTMLButtonElement>, piece: Piece) {
    if (event.button !== 0 || pinch.current) return;
    onSelect(piece.id);
    drag.current = { initial: piece, clientX: event.clientX, clientY: event.clientY, pointer: event.pointerId };
  }

  function touchDistance() {
    const [first, second] = touches.current.values();
    return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('.piece-toolbar')) return;
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const distance = touchDistance();
      if (distance && !pinch.current) {
        clearDrag();
        pan.current = undefined;
        pinch.current = { distance, zoom };
      }
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (drag.current?.pointer === event.pointerId || pinch.current) return;
    onSelect();
    pan.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop,
    };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current) {
        const { distance, zoom: startZoom } = pinch.current;
        const next = touchDistance();
        if (next) onZoom(clamp(startZoom * next / distance, 0.5, 3));
        return;
      }
    }
    if (pan.current?.id === event.pointerId) {
      const { x, y, left, top } = pan.current;
      event.currentTarget.scrollLeft = left + x - event.clientX;
      event.currentTarget.scrollTop = top + y - event.clientY;
      return;
    }
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const dx = event.clientX - active.clientX;
    const dy = event.clientY - active.clientY;
    if (!previewRef.current && Math.hypot(dx, dy) < 3) return;
    const x = active.initial.x + dx / scale;
    const y = active.initial.y + dy / scale;
    const snapX = Math.abs(x - board.width / 2) * scale < 7;
    const snapY = Math.abs(y - board.height / 2) * scale < 7;
    const next = keepVisible({ ...active.initial, x: snapX ? board.width / 2 : x, y: snapY ? board.height / 2 : y }, board);
    previewRef.current = next;
    setPreview(next);
    setGuides({ x: snapX, y: snapY });
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    if (drag.current?.pointer === event.pointerId) {
      if (commit && previewRef.current) onMove(previewRef.current);
      clearDrag();
    }
    touches.current.delete(event.pointerId);
    if (touches.current.size < 2) pinch.current = undefined;
    if (pan.current?.id === event.pointerId) pan.current = undefined;
  }

  return (
    <section className="stage" ref={props.stageRef} tabIndex={-1} aria-label="排版工作区">
      <div className="stage-bar">
        <div className="stage-heading">
          <h2><span className="live-dot" />排版画布</h2>
          <button type="button" className="library-trigger" onClick={props.onSave}><Save size={14} />保存方案</button>
          <button type="button" className="library-trigger stage-library-trigger" aria-haspopup="dialog" onClick={props.onOpenLibrary}>
            <FolderOpen size={14} />我的痛板库
          </button>
        </div>
        <div className="zoom-tools">
          <IconButton label="撤销" onClick={props.onUndo} disabled={!props.canUndo}><RotateCcw size={15} /></IconButton>
          <IconButton label="重做" onClick={props.onRedo} disabled={!props.canRedo}><RotateCw size={15} /></IconButton>
          <span className="tool-divider" />
          <IconButton label="缩小" onClick={() => onZoom(clamp(zoom - 0.1, 0.5, 3))} disabled={zoom <= 0.5}><Minus size={15} /></IconButton>
          <span className="zoom-value" aria-label="当前缩放">{Math.round(zoom * 100)}%</span>
          <IconButton label="放大" onClick={() => onZoom(clamp(zoom + 0.1, 0.5, 3))} disabled={zoom >= 3}><Plus size={15} /></IconButton>
          <IconButton label="适应画布" onClick={() => onZoom(1)}><Scan size={15} /></IconButton>
        </div>
      </div>
      <div className="viewport" ref={viewport} onPointerDown={pointerDown} onPointerMove={pointerMove}
        onPointerUp={(event) => pointerEnd(event, true)} onPointerCancel={(event) => pointerEnd(event, false)}
        onLostPointerCapture={(event) => pointerEnd(event, false)}>
        <div className="stage-scroll">
          <div className="board-frame">
            <Ruler length={board.width} scale={scale} />
            <Ruler length={board.height} scale={scale} vertical />
            <BoardArtwork board={shownBoard} art={art} scale={scale} selected={selected?.id} guides={guides}
              onGrab={grab} onSelect={onSelect} />
            {selected && !preview && (
              <div className="piece-toolbar" aria-label="选中谷子操作" style={{
                left: clamp(selected.x * scale, Math.min(72, board.width * scale / 2), Math.max(board.width * scale - 72, board.width * scale / 2)),
                top: Math.max(2, (selected.y - selected.height / 2) * scale - 42),
              }}>
                <IconButton label="复制 (+1)" onClick={props.onDuplicate}><Copy size={15} /></IconButton>
                <IconButton label="旋转 15°" onClick={props.onRotate}><RotateCw size={15} /></IconButton>
                <IconButton label="置于顶层" onClick={props.onRaise}><Layers size={15} /></IconButton>
                <IconButton label="删除谷子" onClick={props.onDelete}><Trash2 size={15} /></IconButton>
              </div>
            )}
            <div className="canvas-dimensions"><span>{board.width} × {board.height} mm</span><small>痛层可视尺寸</small></div>
          </div>
        </div>
      </div>
      <div className="stage-footer"><span>拖动谷子调整位置</span><span>滚轮 / 双指缩放</span></div>
    </section>
  );
}

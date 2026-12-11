import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CircleHelp, Download, FolderOpen, Image, Layers3, LayoutGrid, PanelTop, ShoppingBag, Sparkles } from 'lucide-react';
import { Stage } from './Board';
import { BatchCropModal } from './BatchCropModal';
import type { CropBatch } from './BatchCropModal';
import { readLocalWorkspace } from './boardLibrary';
import { BoardLibraryModal, SaveBoardModal } from './BoardLibraryDialogs';
import type { BoardSnapshot, LocalWorkspace, SavedBoard } from './boardLibrary';
import { dollTemplateBoard } from './dollTemplates';
import type { DollTemplate } from './dollTemplates';
import { ActivationModal, Dialog, ExportModal } from './Dialogs';
import { useActivation } from './useActivation';
import { BAG_PRESETS, initialBoard, keepVisible, outsideSafe, makeId, SAMPLE_ART, SPECS } from './model';
import type { Art, BoardState, Piece, Spec } from './model';
import { BagPanel, Gallery, SpecControls, Tally } from './Panels';
import type { TallyLine } from './Panels';
import { fillBoard, MAX_FILL_PIECES, mirrorBoard } from './layout';
import type { FillMode, FillOrder } from './layout';
import { SmartPanel } from './SmartPanel';
import { useHistory } from './useHistory';
import { useWorkspaceAutosave } from './useWorkspaceAutosave';

const TABS = [
  { key: 'bag', name: '痛包底板', icon: PanelTop },
  { key: 'art', name: '谷子素材', icon: Image },
  { key: 'layout', name: '智能排版', icon: Sparkles },
] as const;
type Tab = typeof TABS[number]['key'];

const localFile = /\.(png|jpe?g|webp)$/i;

interface InitialWorkspace extends BoardSnapshot {
  imagesByUrl: Map<string, Blob>;
  canPersist: boolean;
}

function registerImage(imagesByUrl: Map<string, Blob>, image: Blob) {
  const url = URL.createObjectURL(image);
  imagesByUrl.set(url, image);
  return url;
}

function restoreWorkspace(
  { art: savedArt, draft }: LocalWorkspace, imagesByUrl: Map<string, Blob>, canPersist: boolean,
): InitialWorkspace {
  const availableArt = new Map(SAMPLE_ART.map((asset) => [asset.id, asset]));
  for (const asset of savedArt) {
    if ('image' in asset) {
      const { image, ...metadata } = asset;
      availableArt.set(asset.id, { ...metadata, url: registerImage(imagesByUrl, image) });
    } else {
      availableArt.set(asset.id, asset);
    }
  }

  const art: Art[] = [];
  for (const id of draft?.artOrder ?? []) {
    const asset = availableArt.get(id);
    if (!asset) continue;
    art.push(asset);
    availableArt.delete(id);
  }
  art.push(...availableArt.values());

  const savedBackground = draft?.background ?? null;
  const background = savedBackground instanceof Blob ? registerImage(imagesByUrl, savedBackground) : savedBackground;
  return {
    board: draft ? { ...draft.board, background } : initialBoard,
    art, zoom: draft?.zoom ?? 1, activeArt: draft?.activeArt ?? SAMPLE_ART[0].id, spec: draft?.spec ?? SPECS[0],
    imagesByUrl, canPersist,
  };
}

export function App() {
  const [workspace, setWorkspace] = useState<InitialWorkspace>();

  useEffect(() => {
    const imagesByUrl = new Map<string, Blob>();
    let active = true;
    async function load() {
      try {
        const saved = await readLocalWorkspace();
        if (active) setWorkspace(restoreWorkspace(saved, imagesByUrl, true));
      } catch {
        if (active) setWorkspace(restoreWorkspace({ art: [] }, imagesByUrl, false));
      }
    }
    void load();
    return () => {
      active = false;
      for (const url of imagesByUrl.keys()) URL.revokeObjectURL(url);
      imagesByUrl.clear();
    };
  }, []);

  if (!workspace) return <p className="toast" role="status">正在加载本地工作区…</p>;
  return <Studio initial={workspace} />;
}

function Studio({ initial }: { initial: InitialWorkspace }) {
  const { imagesByUrl } = initial;
  const { board, commit, undo, redo, canUndo, canRedo } = useHistory(initial.board);
  const [zoom, setZoom] = useState(initial.zoom);
  const [tab, setTab] = useState<Tab>('bag');
  const [drawer, setDrawer] = useState(false);
  const [art, setArt] = useState(initial.art);
  const [activeArt, setActiveArt] = useState(initial.activeArt);
  const [fillArtIds, setFillArtIds] = useState<string[]>();
  const [spec, setSpec] = useState(initial.spec);
  const [selectedId, setSelectedId] = useState<string>();
  const [message, setMessage] = useState(initial.canPersist ? '' : '本地存储暂不可用，刷新页面可重试。');
  const stageRef = useRef<HTMLElement>(null);
  const [modal, setModal] = useState<'activation' | 'clear' | 'tally' | 'export' | 'batch-crop' | 'save-board' | 'library'>();
  const [template, setTemplate] = useState<DollTemplate>();
  const { isActivated, activate } = useActivation();
  const pending = useRef<() => void>();

  useWorkspaceAutosave({ board, art, zoom, activeArt, spec }, imagesByUrl, initial.canPersist, setMessage);

  function closeModal() {
    pending.current = undefined;
    setModal(undefined);
  }

  function openLibrary() {
    setModal('library');
  }

  function requireActivation(action: () => void) {
    if (isActivated) action();
    else {
      pending.current = action;
      setModal('activation');
    }
  }

  const selected = board.pieces.find(({ id }) => id === selectedId);
  const outside = board.pieces.filter((piece) => outsideSafe(piece, board)).length;

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  function update(settings: Partial<BoardState>) {
    commit((state) => ({ ...state, ...settings }));
  }

  function resize(presetId: string, width: number, height: number) {
    commit((state) => {
      const next = { ...state, presetId, width, height };
      return { ...next, pieces: state.pieces.map((piece) => keepVisible({
        ...piece, x: piece.x + (width - state.width) / 2, y: piece.y + (height - state.height) / 2,
      }, next)) };
    });
  }

  function selectPreset(id: string) {
    const preset = BAG_PRESETS.find((item) => item.id === id);
    resize(id, preset?.widthMm ?? board.width, preset?.heightMm ?? board.height);
  }

  function storeFile(file: Blob) {
    return registerImage(imagesByUrl, file);
  }

  async function readImage(url: string) {
    const local = imagesByUrl.get(url);
    if (local) return local;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not read the image');
    return response.blob();
  }

  function loadBoard(design: SavedBoard) {
    const existing = new Map(art.map((asset) => [asset.id, asset]));
    const restored = design.art.map(({ image, ...asset }) => {
      const current = existing.get(asset.id);
      if (current && imagesByUrl.has(current.url)) return current;
      return { ...asset, url: storeFile(image) };
    });
    const restoredIds = new Set(restored.map(({ id }) => id));
    setArt((current) => [...restored, ...current.filter(({ id }) => !restoredIds.has(id))]);
    const background = design.background && storeFile(design.background);
    commit(() => ({ ...design.board, background }));
    setZoom(design.zoom);
    setSpec(design.spec);
    setActiveArt(design.activeArt);
    setFillArtIds(undefined);
    setSelectedId(undefined);
    setDrawer(false);
    closeModal();
    setMessage('已加载痛板方案');
    requestAnimationFrame(() => {
      stageRef.current?.focus({ preventScroll: true });
      stageRef.current?.scrollIntoView({ block: 'nearest' });
    });
  }

  async function uploadImages(files: File[], background = false) {
    if (!files.length) return;
    const loaded = await Promise.all(files.map(async (file): Promise<Art | null> => {
      if (!localFile.test(file.name) && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return null;
      const url = storeFile(file);
      const image = new window.Image();
      image.src = url;
      try {
        if (image.decode) await image.decode();
        else await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve();
          image.onerror = reject;
        });
        return { id: makeId(), name: file.name.replace(localFile, ''), url };
      } catch {
        URL.revokeObjectURL(url);
        imagesByUrl.delete(url);
        return null;
      }
    }));
    const images = loaded.filter((item): item is Art => item !== null);
    if (images.length < files.length) setMessage('部分图片无法读取，请选择 JPG、PNG 或 WebP。');
    if (!images.length) return;
    if (background) update({ background: images[0].url });
    else {
      setArt((current) => [...current, ...images]);
      setActiveArt(images[0].id);
    }
  }

  function addCroppedArt(batch: CropBatch) {
    const images = batch.files.map((file, index): Art => ({
      id: makeId(), url: storeFile(file), name: `${batch.name} · ${index + 1}`, spec: batch.spec,
    }));
    setArt((current) => [...images, ...current]);
    setActiveArt(images[0].id);
    setFillArtIds(images.map(({ id }) => id));
    setTab('art');
    setDrawer(true);
    closeModal();
    setMessage(`已将 ${images.length} 张柄图加入柄图库`);
  }

  function applyTemplate(choice: DollTemplate) {
    const assets = choice.items.map((item) => item.art);
    setArt((current) => {
      const library = new Map(current.map((image) => [image.id, image]));
      for (const image of assets) if (!library.has(image.id)) library.set(image.id, image);
      return [...library.values()];
    });
    update(dollTemplateBoard(choice));
    setSelectedId(undefined);
    setTemplate(undefined);
    setDrawer(false);
    setMessage(`已套用「${choice.name}」模板`);
  }

  function addPiece(image: Art) {
    setActiveArt(image.id);
    const pieceSpec = image.spec ?? spec;
    if (pieceSpec.width > board.width || pieceSpec.height > board.height) {
      setMessage('此规格超出痛层尺寸，请选择更小的谷子。');
      return;
    }
    const piece = { ...pieceSpec, artId: image.id, id: makeId(), x: board.width / 2, y: board.height / 2, angle: 0 };
    commit((state) => ({ ...state, pieces: [...state.pieces, piece] }));
    setSelectedId(piece.id);
    setDrawer(false);
  }

  function move(piece: Piece) {
    commit((state) => ({ ...state, pieces: state.pieces.map((current) => current.id === piece.id ? piece : current) }));
  }

  function duplicate() {
    if (!selected) return;
    const copy = keepVisible({ ...selected, id: makeId(), x: selected.x + 8, y: selected.y + 8 }, board);
    update({ pieces: [...board.pieces, copy] });
    setSelectedId(copy.id);
  }

  function remove() {
    if (!selected) return;
    update({ pieces: board.pieces.filter(({ id }) => id !== selected.id) });
    setSelectedId(undefined);
  }

  function changeFillSelection(ids: string[]) {
    setFillArtIds(ids);
    if (ids.length === 1) setActiveArt(ids[0]);
  }

  function applyFill(artwork: Art[], mode: FillMode, spacing: number, order: FillOrder) {
    const materials = artwork.map((image) => ({ artId: image.id, spec: image.spec ?? spec }));
    const pieces = fillBoard(board, materials, spacing, mode, order);
    if (!pieces) {
      setMessage(`单次铺满最多 ${MAX_FILL_PIECES} 个谷子，请增大间距或规格。`);
      return;
    }
    if (!pieces.length) {
      setMessage('当前规格放不进安全扎板区。');
      return;
    }
    update({ pieces });
    setSelectedId(undefined);
    setDrawer(false);
    if (pieces.length < artwork.length) setMessage(`安全扎板区可放 ${pieces.length} 个谷子，部分柄图未排入。`);
  }

  function applyMirror() {
    const copies = mirrorBoard(board);
    if (!copies.length) {
      setMessage('左侧没有可新增镜像的谷子。');
      return;
    }
    update({ pieces: [...board.pieces, ...copies] });
    setDrawer(false);
    setMessage(`已镜像添加 ${copies.length} 个谷子`);
  }

  function clearBoard() {
    update({ pieces: [] });
    setSelectedId(undefined);
    setDrawer(false);
  }

  function toggleSettingsDrawer() {
    setDrawer(!drawer);
    if (drawer) requestAnimationFrame(() => stageRef.current?.scrollIntoView({ block: 'nearest' }));
  }

  const groups = new Map<string, TallyLine>();
  for (const piece of board.pieces) {
    const key = `${piece.artId}-${piece.width}-${piece.height}-${piece.shape}-${piece.kind ?? ''}`;
    const existing = groups.get(key);
    if (existing) existing.count++;
    else groups.set(key, { key, art: art.find(({ id }) => id === piece.artId), spec: piece, count: 1 });
  }

  const gallery = <Gallery art={art} active={activeArt} onAdd={addPiece} onUpload={uploadImages}
    onBatchCrop={() => setModal('batch-crop')} />;
  const renderSettings = () => {
    if (tab === 'art') return <div className="panel-content">
      <section className="control-section"><h3>谷子规格</h3><SpecControls spec={spec} setSpec={setSpec} /></section>
      <div className="mobile-gallery">{gallery}</div>
    </div>;
    if (tab === 'layout') {
      const byId = new Map(art.map((image) => [image.id, image]));
      const ids = fillArtIds ?? [byId.has(activeArt) ? activeArt : art[0]?.id];
      const selectedArt = ids.flatMap((id) => {
        const image = id === undefined ? undefined : byId.get(id);
        return image ? [image] : [];
      });
      return <SmartPanel art={art} selectedArt={selectedArt} spec={spec} setSpec={setSpec} onSelectionChange={changeFillSelection}
        onFill={(mode, spacing, order) => requireActivation(() => applyFill(selectedArt, mode, spacing, order))}
        onMirror={applyMirror} onClear={() => setModal('clear')}
        onTemplate={(choice) => { if (board.pieces.length) setTemplate(choice); else applyTemplate(choice); }}
        hasPieces={board.pieces.length > 0} />;
    }
    return <BagPanel board={board} onPreset={selectPreset}
      onDimension={(axis, value) => {
        if (value !== board[axis]) resize('custom', axis === 'width' ? value : board.width, axis === 'height' ? value : board.height);
      }} onUpdate={update} onBackground={(files) => void uploadImages(files, true)} />;
  };

  return (
    <>
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><ShoppingBag size={21} strokeWidth={1.8} /><Sparkles size={9} /></span>
          <span>ItaBag <em>Studio</em></span></div>
        <div className="header-actions">
          <button className="quantity" onClick={() => setModal('tally')}><Layers3 size={16} /><span>共需 <strong>{board.pieces.length}</strong> 个谷子</span><ChevronDown size={13} /></button>
          <button className="primary" onClick={() => requireActivation(() => setModal('export'))}><Download size={16} /><span>导出高清图</span></button>
        </div>
      </header>
      <main className="page">
        <h1 className="intro-title">痛包排版工作室</h1>
        <div className="studio">
          <aside className={`panel settings ${drawer ? 'drawer-open' : ''}`} aria-label="排版设置">
            <div className="panel-title"><LayoutGrid size={17} /><h2>排版设置</h2></div>
            <button type="button" className="settings-drawer-toggle" aria-expanded={drawer} aria-controls="settings-body"
              aria-label={drawer ? '收起排版设置，预览画布' : '展开排版设置'} onClick={toggleSettingsDrawer}>
              <span><ChevronDown size={17} aria-hidden="true" /></span>
            </button>
            <nav className="tabs" aria-label="工作区导航">
              {TABS.map(({ key, name, icon: Icon }) => <button key={key} aria-pressed={tab === key} data-active={tab === key}
                onClick={() => { setTab(key); setDrawer((shown) => tab !== key || !shown); }}><Icon size={15} />{name}</button>)}
              <button type="button" className="mobile-library-trigger" aria-haspopup="dialog" onClick={openLibrary}>
                <FolderOpen size={15} />我的痛板库
              </button>
            </nav>
            <div id="settings-body" className="settings-body">{renderSettings()}</div>
          </aside>
          <Stage board={board} art={art} selected={selected} zoom={zoom} stageRef={stageRef} onZoom={setZoom}
            onSave={() => setModal('save-board')} onOpenLibrary={openLibrary}
            onSelect={setSelectedId} onMove={move}
            canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} onDuplicate={duplicate}
            onRotate={() => selected && move(keepVisible({ ...selected, angle: (selected.angle + 15) % 360 }, board))}
            onRaise={() => selected && update({ pieces: [...board.pieces.filter(({ id }) => id !== selected.id), selected] })}
            onDelete={remove} />
          <aside className="panel asset-panel" aria-label="谷子素材">
            <div className="panel-title"><Image size={17} /><h2>谷子素材</h2></div>
            <div className="panel-content">
              {gallery}
              <Tally groups={[...groups.values()]} total={board.pieces.length} summary />
            </div>
          </aside>
        </div>
        <footer className="page-footer">
          <span><CircleHelp size={14} /> 所有图片仅在当前浏览器中处理</span>
          {board.safe && outside > 0 && <span className="outside-warning" role="status">{outside} 个谷子超出安全扎板区</span>}
        </footer>
      </main>
      {modal === 'tally' && <Dialog title="食量统计" onClose={closeModal}>
        <div className="dialog-body"><p>共需 <strong>{board.pieces.length}</strong> 个谷子</p>
          <Tally groups={[...groups.values()]} total={board.pieces.length} />
        </div>
      </Dialog>}
      {modal === 'clear' && <Dialog title="清空画布？" onClose={closeModal}>
        <div className="dialog-body">
          <p>将移除画布上的全部 {board.pieces.length} 个谷子。可以通过撤销恢复摆放。</p>
          <div className="dialog-actions"><button className="secondary" onClick={closeModal}>取消</button>
            <button className="primary destructive" onClick={() => { clearBoard(); closeModal(); }}>确认清空</button></div>
        </div>
      </Dialog>}
      {modal === 'activation' && <ActivationModal onClose={closeModal} onActivate={async (code) => {
        const result = await activate(code);
        if (result !== 'success') return result;
        const action = pending.current;
        closeModal();
        action?.();
        return result;
      }} />}
      {template && <Dialog title={`套用「${template.name}」模板？`} onClose={() => setTemplate(undefined)}>
        <div className="dialog-body">
          <p>将替换当前包型、底板和摆放。套用后可以撤销。</p>
          <div className="dialog-actions">
            <button className="secondary" onClick={() => setTemplate(undefined)}>取消</button>
            <button className="primary" onClick={() => applyTemplate(template)}>确认套用</button>
          </div>
        </div>
      </Dialog>}
      {modal === 'batch-crop' && <BatchCropModal onClose={closeModal} onComplete={addCroppedArt} />}
      {modal === 'export' && <ExportModal board={board} art={art} onClose={closeModal} />}
      {modal === 'save-board' && <SaveBoardModal snapshot={{ board, art, zoom, activeArt, spec }} readImage={readImage}
        onClose={closeModal} onSaved={openLibrary} />}
      {modal === 'library' && <BoardLibraryModal onClose={closeModal} onLoad={loadBoard} />}
      {message && <div className="toast" role="status">{message}</div>}
    </>
  );
}

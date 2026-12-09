import { useEffect, useRef, useState } from 'react';
import { FolderOpen, Save, Trash2 } from 'lucide-react';
import { deleteSavedBoard, listBoardCards, readSavedBoard, saveLocalBoard } from './boardLibrary';
import type { BoardCard, BoardSnapshot, SavedBoard } from './boardLibrary';
import { Dialog } from './Dialogs';
import { ExportArtwork, renderPng } from './export';
import { BAG_PRESETS } from './model';

const savedTime = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export function SaveBoardModal({ snapshot, readImage, onClose, onSaved }: {
  snapshot: BoardSnapshot;
  readImage: (url: string) => Promise<Blob>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [design] = useState(() => snapshot);
  const [name, setName] = useState(() => {
    const { presetId, width, height } = design.board;
    const bag = BAG_PRESETS.find((preset) => preset.id === presetId)?.name ?? `自定义 ${width} × ${height} mm`;
    return `${bag} · ${new Date().toLocaleDateString('zh-CN')}`;
  });
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const source = useRef<HTMLDivElement>(null);

  async function save() {
    const node = source.current?.firstElementChild;
    if (busy.current || !name.trim() || !(node instanceof HTMLElement)) return;
    busy.current = true;
    setSaving(true);
    setError(false);
    try {
      const png = await renderPng(node, design.board, design.art, 1);
      const thumbnail = await (await fetch(png)).blob();
      await saveLocalBoard(design, name.trim(), thumbnail, readImage);
    } catch {
      setError(true);
      setSaving(false);
      return;
    } finally {
      busy.current = false;
    }
    onSaved();
  }

  return (
    <>
      <div className="export-source" ref={source} aria-hidden="true">
        <ExportArtwork board={design.board} art={design.art} />
      </div>
      <Dialog title="保存方案" busy={saving} onClose={() => { if (!busy.current) onClose(); }}>
        <form className="dialog-body" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label className="field-label">痛板名称
            <input className="dialog-input" value={name} autoFocus maxLength={80} required disabled={saving}
              onChange={(event) => setName(event.target.value)} />
          </label>
          <p>方案和图片保存在当前浏览器的「我的痛板库」。</p>
          {error && <p className="dialog-error" role="alert">保存失败，请检查浏览器的本地存储空间和权限后重试。</p>}
          <button className="primary dialog-submit" type="submit" disabled={saving || !name.trim()}>
            <Save size={16} />{saving ? '正在保存…' : '保存到痛板库'}
          </button>
        </form>
      </Dialog>
    </>
  );
}

function BoardPreview({ card }: { card: BoardCard }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(card.thumbnail);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [card.thumbnail]);

  return (
    <>
      <span className="library-preview">
        {url && <img alt={`${card.name}的痛板预览`} src={url} loading="lazy" draggable={false} />}
      </span>
      <span className="library-card-info">
        <strong>{card.name}</strong>
        <span className="library-card-details">
          <span>{card.width} × {card.height} mm</span>
          <span>{card.pieceCount} 个谷子</span>
        </span>
        <time dateTime={new Date(card.savedAt).toISOString()}>{savedTime.format(card.savedAt)}</time>
      </span>
    </>
  );
}

export function BoardLibraryModal({ onClose, onLoad }: {
  onClose: () => void;
  onLoad: (design: SavedBoard) => void;
}) {
  const [cards, setCards] = useState<BoardCard[]>();
  const [active, setActive] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<'load' | 'delete'>();
  const [error, setError] = useState('');
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void listBoardCards().then(
      (result) => {
        if (!cancelled) {
          setCards(result);
          setLoading(false);
        }
      },
      () => {
        if (!cancelled) {
          setError('无法打开痛板库，请检查浏览器的本地存储权限。');
          setLoading(false);
        }
      },
    );
    return () => { cancelled = true; };
  }, []);

  function select(id: string) {
    setActive(active === id ? undefined : id);
    setConfirmDelete(false);
    setError('');
  }

  async function manage(id: string, nextAction: 'load' | 'delete') {
    if (busy.current) return;
    busy.current = true;
    setAction(nextAction);
    setError('');
    try {
      if (nextAction === 'load') {
        const design = await readSavedBoard(id);
        if (!design) {
          setCards((current) => current?.filter((card) => card.id !== id));
          setError('该方案已删除。');
          return;
        }
        onLoad(design);
      } else {
        await deleteSavedBoard(id);
        setCards((current) => current?.filter((card) => card.id !== id));
        setActive(undefined);
        setConfirmDelete(false);
      }
    } catch {
      setError(nextAction === 'load' ? '无法加载该方案，请重试。' : '无法删除该方案，请重试。');
    } finally {
      busy.current = false;
      setAction(undefined);
    }
  }

  return (
    <Dialog title="我的痛板库" className="library-dialog" busy={Boolean(action)}
      onClose={() => { if (!busy.current) onClose(); }}>
      <div className="dialog-body">
        {loading && <p role="status">正在读取本地方案…</p>}
        {error && <p className="dialog-error" role="alert">{error}</p>}
        {cards?.length === 0 && <div className="library-empty"><FolderOpen size={24} />保存方案后，可以在这里继续编辑。</div>}
        {!!cards?.length && (
          <ul className="library-grid">
            {cards.map((card) => {
              const expanded = active === card.id;
              return (
                <li className="library-card" data-expanded={expanded} key={card.id}>
                  <button type="button" className="library-card-button" aria-label={card.name} aria-expanded={expanded}
                    aria-controls={expanded ? `library-actions-${card.id}` : undefined}
                    disabled={Boolean(action)} onClick={() => select(card.id)}>
                    <BoardPreview card={card} />
                  </button>
                  {expanded && <div className="library-card-actions" id={`library-actions-${card.id}`}>
                    {confirmDelete ? (
                      <>
                        <p>删除「{card.name}」？</p>
                        <button type="button" className="secondary" disabled={Boolean(action)}
                          onClick={() => setConfirmDelete(false)}>取消</button>
                        <button type="button" className="primary destructive" disabled={Boolean(action)}
                          onClick={() => void manage(card.id, 'delete')}>
                          {action === 'delete' ? '正在删除…' : '确认删除'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="primary" disabled={Boolean(action)}
                          onClick={() => void manage(card.id, 'load')}>
                          <FolderOpen size={15} />{action === 'load' ? '正在加载…' : '加载到画布继续编辑'}
                        </button>
                        <button type="button" className="secondary library-delete" disabled={Boolean(action)}
                          onClick={() => setConfirmDelete(true)}><Trash2 size={15} />删除方案</button>
                      </>
                    )}
                  </div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

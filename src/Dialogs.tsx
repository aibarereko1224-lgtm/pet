import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Download, KeyRound, X } from 'lucide-react';
import { ExportArtwork, renderPng } from './export';
import type { Art, BoardState } from './model';

export function Dialog({ title, children, onClose, className }: {
  title: string; children: ReactNode; onClose: () => void; className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === 'function') element.showModal();
    else {
      element.setAttribute('open', '');
      element.classList.add('dialog-fallback');
      element.querySelector<HTMLElement>('[autofocus], button, input')?.focus();
    }
    return () => {
      if (typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
      previous?.focus();
    };
  }, []);
  return (
    <dialog className={className ? `dialog ${className}` : 'dialog'} ref={dialog} aria-labelledby={titleId} aria-modal="true"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="dialog-card">
        <div className="dialog-heading"><h2 id={titleId}>{title}</h2>
          <button className="icon-button" aria-label="关闭" onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const ACTIVATION_KEY = 'itabag-studio-activated';

export function useActivation() {
  const [isActivated, setActivated] = useState(() => {
    try { return localStorage.getItem(ACTIVATION_KEY) === 'true'; }
    catch { return false; }
  });

  function activate(code: string) {
    if (code.trim().toUpperCase() !== 'ITABAG2026') return false;
    setActivated(true);
    try { localStorage.setItem(ACTIVATION_KEY, 'true'); }
    catch { /* Session activation remains available when storage is blocked. */ }
    return true;
  }

  return { isActivated, activate };
}

export function ActivationModal({ onActivate, onClose }: { onActivate: (code: string) => boolean; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  return (
    <Dialog title="激活 ItaBag Studio" onClose={onClose}>
      <form className="dialog-body" onSubmit={(event) => { event.preventDefault(); setError(!onActivate(code)); }}>
        <p>输入激活码，解锁智能铺满与高清导出。</p>
        <p className="activation-hint"><KeyRound size={15} />测试码 <strong>ITABAG2026</strong></p>
        <label className="field-label">激活码
          <input className="dialog-input" autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
            value={code} onChange={(event) => { setCode(event.target.value); setError(false); }} required aria-invalid={error} />
        </label>
        {error && <p className="dialog-error" role="alert">激活码有误，请核对后再试。</p>}
        <button className="primary dialog-submit" type="submit">激活并继续</button>
      </form>
    </Dialog>
  );
}

export function ExportModal({ board, art, onClose }: {
  board: BoardState; art: Art[]; onClose: () => void;
}) {
  const [snapshot] = useState(() => ({ board, art }));
  const source = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState({ ratio: 3 });
  const [result, setResult] = useState<{ request: typeof request; url?: string }>();
  const working = result?.request !== request;
  const url = working ? undefined : result.url;

  useEffect(() => {
    const node = source.current?.firstElementChild;
    if (!(node instanceof HTMLElement)) return;
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      try {
        const url = await renderPng(node, snapshot.board, snapshot.art, request.ratio);
        if (!cancelled) setResult({ request, url });
      } catch {
        if (!cancelled) setResult({ request });
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [request, snapshot]);

  return (
    <>
      <div className="export-source" ref={source} aria-hidden="true"><ExportArtwork {...snapshot} /></div>
      <Dialog title="导出高清图" onClose={onClose}>
        <div className="dialog-body">
          <label className="field-label">PNG 清晰度
            <select className="dialog-input" value={request.ratio} onChange={(event) => setRequest({ ratio: Number(event.target.value) })}>
              <option value={2}>2× 高清</option>
              <option value={3}>3× 超清</option>
            </select>
          </label>
          {working && <p role="status">正在生成高清图…</p>}
          {!working && !url && <>
            <p className="dialog-error" role="alert">生成图片失败，请重试或切换至 2×。</p>
            <button className="secondary" onClick={() => setRequest({ ratio: request.ratio })}>重试</button>
          </>}
          {url && <div className="export-result">
            <p className="export-save-hint">「手机端请直接长按下方图片保存到相册」</p>
            <img src={url} alt="PNG 排版效果预览" />
            <a className="primary" href={url} download="itabag-studio.png"><Download size={16} />直接下载 PNG</a>
          </div>}
        </div>
      </Dialog>
    </>
  );
}

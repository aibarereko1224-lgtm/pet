import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { saveLocalWorkspace } from './boardLibrary';
import type { BoardSnapshot, GalleryAsset } from './boardLibrary';
import type { Art } from './model';

const SAVE_DELAY = 350;

export function useWorkspaceAutosave(
  { board, art, zoom, activeArt, spec }: BoardSnapshot,
  imagesByUrl: ReadonlyMap<string, Blob>,
  enabled: boolean,
  reportError: (message: string) => void,
) {
  const snapshot = useMemo(() => ({ board, art, zoom, activeArt, spec }), [board, art, zoom, activeArt, spec]);
  const latest = useRef<BoardSnapshot>();
  const pending = useRef<BoardSnapshot>();
  const persisted = useRef(new Map<string, Art>());

  const flush = useCallback(() => {
    const next = pending.current;
    if (!next) return;
    pending.current = undefined;

    const added = next.art.filter((asset) => persisted.current.get(asset.id) !== asset);
    const assets: GalleryAsset[] = added.map(({ url, ...asset }) => {
      const image = imagesByUrl.get(url);
      return image ? { ...asset, image } : { ...asset, url };
    });
    const { background: backgroundUrl, ...board } = next.board;
    const background = backgroundUrl ? imagesByUrl.get(backgroundUrl) ?? backgroundUrl : null;

    void saveLocalWorkspace({ board, background, zoom: next.zoom, activeArt: next.activeArt, spec: next.spec,
      artOrder: next.art.map(({ id }) => id),
    }, assets).then(() => {
      for (const asset of added) persisted.current.set(asset.id, asset);
    }, () => {
      if (latest.current === next) {
        pending.current = next;
        reportError('本地自动保存失败，继续编辑或切换页面时会重试。');
      }
    });
  }, [imagesByUrl, reportError]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const previous = latest.current;
    if (previous === snapshot) return;
    latest.current = snapshot;
    if (!previous) {
      for (const asset of snapshot.art) persisted.current.set(asset.id, asset);
      return;
    }

    pending.current = snapshot;
    if (snapshot.art !== previous.art) {
      flush();
      return;
    }
    const timeout = window.setTimeout(flush, SAVE_DELAY);
    return () => window.clearTimeout(timeout);
  }, [enabled, flush, snapshot]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const onVisibilityChange = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flush);
    };
  }, [enabled, flush]);
}

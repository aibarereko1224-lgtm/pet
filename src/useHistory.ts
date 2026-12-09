import { useState } from 'react';

export function useHistory<T>(initial: T) {
  const [history, setHistory] = useState({ past: [] as T[], present: initial, future: [] as T[] });

  function commit(update: (current: T) => T) {
    setHistory(({ past, present, future }) => {
      const next = update(present);
      if (Object.is(next, present)) return { past, present, future };
      return { past: [...past.slice(-59), present], present: next, future: [] };
    });
  }

  function undo() {
    setHistory(({ past, present, future }) => {
      if (!past.length) return { past, present, future };
      return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };
    });
  }

  function redo() {
    setHistory(({ past, present, future }) => {
      if (!future.length) return { past, present, future };
      return { past: [...past, present], present: future[0], future: future.slice(1) };
    });
  }

  return { board: history.present, commit, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}

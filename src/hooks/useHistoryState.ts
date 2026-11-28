import { useCallback, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY = 80;

export function useHistoryState<T>(initial: T) {
  const [history, setHistory] = useState<HistoryState<T>>({
    past: [],
    present: initial,
    future: [],
  });

  const apply = useCallback((updater: (current: T) => T, record = true) => {
    setHistory((current) => {
      const next = updater(current.present);
      if (next === current.present) return current;
      if (!record) return { ...current, present: next };
      return {
        past: [...current.past.slice(-(MAX_HISTORY - 1)), current.present],
        present: next,
        future: [],
      };
    });
  }, []);

  const commitFrom = useCallback((base: T) => {
    setHistory((current) => {
      if (current.present === base) return current;
      return {
        past: [...current.past.slice(-(MAX_HISTORY - 1)), base],
        present: current.present,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future].slice(0, MAX_HISTORY),
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((current) => {
      if (current.future.length === 0) return current;
      const [next, ...rest] = current.future;
      return {
        past: [...current.past.slice(-(MAX_HISTORY - 1)), current.present],
        present: next,
        future: rest,
      };
    });
  }, []);

  const reset = useCallback((value: T) => {
    setHistory({ past: [], present: value, future: [] });
  }, []);

  return {
    present: history.present,
    apply,
    commitFrom,
    undo,
    redo,
    reset,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    historyDepth: history.past.length,
  };
}

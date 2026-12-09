// Small UI choices (open/closed sections) remembered in this browser.

import { useState } from 'preact/hooks';

const KEY = 'swrl-rule-builder:ui';

function readAll(): Record<string, boolean> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'));
  } catch {
    return {};
  }
}

/** A boolean choice kept in localStorage. Falls back to memory only when storage is blocked. */
export function usePref(name: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => readAll()[name] ?? initial);
  const set = (v: boolean): void => {
    setValue(v);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [name]: v }));
    } catch {
      // Storage blocked: the choice lasts until the page closes.
    }
  };
  return [value, set];
}

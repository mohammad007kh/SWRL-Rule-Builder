// UI strings added for the mobile layout, menus and toasts, in one place so they can be translated.
// Older strings still live in their components; the Help text lives in Help.tsx.

import type { Zone } from '../model/types';

export const ZONE_NAME: Record<Zone, string> = { body: 'IF', head: 'THEN' };

export const T = {
  panels: { palette: 'Palette', editor: 'Rules', output: 'Output', nav: 'Panels' },
  header: {
    more: 'More actions',
    load: 'Load .owl file',
    reading: 'Reading…',
    downloadSample: 'Download sample .owl',
    useSample: 'Use sample',
    help: 'Help',
    theme: { system: '◐ Theme: System', light: '☀ Theme: Light', dark: '☾ Theme: Dark' },
  },
  card: {
    menu: (pred: string) => `Actions for ${pred}`,
    up: 'Move up',
    down: 'Move down',
    moveTo: (zone: Zone) => `Move to ${ZONE_NAME[zone]}`,
    duplicate: 'Duplicate',
    delete: 'Delete',
  },
  zone: {
    add: '+ Add',
    addLabel: (zone: Zone) => `Add an item to ${ZONE_NAME[zone]} from the palette`,
    empty: 'Empty. Tap + Add to choose an item.',
  },
  palette: {
    tapHint: (zone: Zone) => `Tap an item to add it to ${ZONE_NAME[zone]}.`,
  },
  toast: {
    added: (label: string, zone: Zone) => `Added ${label} to ${ZONE_NAME[zone]}`,
    undo: 'Undo',
    close: 'Close message',
  },
  rules: {
    menu: (name: string) => `Move ${name}`,
    up: 'Move up',
    down: 'Move down',
  },
  diagram: { zoom: 'Diagram size', fit: 'Fit', full: '100%' },
  code: { wrap: 'Wrap lines' },
} as const;

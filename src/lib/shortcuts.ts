const SPECIAL_KEYS: Record<string, string> = {
  ' ': 'space',
  Escape: 'escape',
  Enter: 'enter',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  Insert: 'insert',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  '+': '+',
  '-': '-',
  '=': '=',
  ',': ',',
  '.': '.',
  '/': '/',
  '\\': '\\',
  '[': '[',
  ']': ']',
  ';': ';',
  "'": "'",
  '`': '`',
};

export function normalizeShortcut(event: KeyboardEvent): string | null {
  const key = SPECIAL_KEYS[event.key] || (event.key.length === 1 ? event.key.toLowerCase() : null);
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('ctrl');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  if (event.metaKey) parts.push('meta');
  parts.push(key);
  return parts.join('+');
}

export function shortcutMatches(event: KeyboardEvent, shortcut: string): boolean {
  return normalizeShortcut(event) === shortcut.toLowerCase();
}

export function formatShortcut(shortcut: string): string {
  if (!shortcut) return '未设置';
  const labels: Record<string, string> = {
    ctrl: 'Ctrl',
    alt: 'Alt',
    shift: 'Shift',
    meta: 'Win',
    pageup: 'Page Up',
    pagedown: 'Page Down',
    escape: 'Esc',
    space: 'Space',
    up: '↑',
    down: '↓',
    left: '←',
    right: '→',
    '[': '[',
    ']': ']',
    ',': ',',
    '=': '=',
    '-': '-',
  };
  return shortcut
    .split('+')
    .map((part) => labels[part] || part.toUpperCase())
    .join(' + ');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable ||
    target.closest('[contenteditable="true"]') !== null
  );
}

export function findActionForShortcut(
  shortcuts: Record<string, string>,
  event: KeyboardEvent,
): string | null {
  const pressed = normalizeShortcut(event);
  if (!pressed) return null;
  for (const [action, shortcut] of Object.entries(shortcuts)) {
    if (shortcut && shortcut.toLowerCase() === pressed) return action;
  }
  return null;
}

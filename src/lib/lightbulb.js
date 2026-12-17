// Lightbulb (the local news app) opens Quill with ?from=lightbulb. When the
// puzzle's done, "Back to Lightbulb" hands the result back to the app, so
// its Games page can show the grid and streak. Remembered for the visit,
// since the page can drop the query string.
const KEY = 'quill-from-lightbulb';

function remember(search, storage) {
  try {
    if (new URLSearchParams(search).get('from') === 'lightbulb') storage.setItem(KEY, '1');
    return storage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

let fromLightbulb = null;

export function cameFromLightbulb(search = typeof window === 'undefined' ? '' : window.location.search, storage = typeof window === 'undefined' ? null : window.sessionStorage) {
  if (fromLightbulb === null) fromLightbulb = storage ? remember(search, storage) : false;
  return fromLightbulb;
}

// Test hook.
export function resetFromLightbulb() {
  fromLightbulb = null;
}

export function lightbulbReturnUrl({ date, shareText, streak, best }) {
  const params = new URLSearchParams({ d: date, t: shareText, s: String(streak ?? 0), b: String(best ?? 0) });
  return `lightbulb://quill?${params}`;
}

// Read at load, before anything can change the address.
cameFromLightbulb();

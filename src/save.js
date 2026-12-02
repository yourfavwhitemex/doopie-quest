// Local saving with graceful fallback when storage is unavailable.
const KEY = 'doopieQuest.save.v1';
const SETTINGS_KEY = 'doopieQuest.settings.v1';
let memory = {};
let available = null;

export function storageAvailable() {
  if (available !== null) return available;
  try { const k = '__dq_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); available = true; }
  catch { available = false; }
  return available;
}
function get(k) { try { return storageAvailable() ? localStorage.getItem(k) : (memory[k] ?? null); } catch { return memory[k] ?? null; } }
function set(k, v) {
  try { if (storageAvailable()) { localStorage.setItem(k, v); return true; } } catch (e) { console.warn('Save failed', e); }
  memory[k] = v; return false;
}
function del(k) { try { if (storageAvailable()) localStorage.removeItem(k); } catch {} delete memory[k]; }

export function hasSave() { return !!get(KEY); }
export function loadGame() {
  const raw = get(KEY); if (!raw) return null;
  try { const d = JSON.parse(raw); return d && d.version === 1 ? d : null; } catch { return null; }
}
export function saveGame(state) {
  const data = { version: 1, savedAt: Date.now(), ...state };
  return set(KEY, JSON.stringify(data));
}
export function deleteSave() { del(KEY); }
export function loadSettings() { try { return JSON.parse(get(SETTINGS_KEY) || '{}'); } catch { return {}; } }
export function saveSettings(s) { set(SETTINGS_KEY, JSON.stringify(s)); }

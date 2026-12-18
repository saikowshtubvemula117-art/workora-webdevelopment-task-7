// storage.js: keeping the tasks after a refresh, as in Day Board (task 3), finished. storage is the
// browser's localStorage in the page; check.mjs passes a stand-in with the same two methods.

export const STORAGE_KEY = 'day-board.tasks';

// Store the tasks as JSON text. false when the browser refuses (storage full or turned off).
export function saveTasks(storage, tasks) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}

// The saved tasks, or [] when there are none, or when what is saved is broken. Stored text can be
// anything, so only entries that look like tasks are kept.
export function loadTasks(storage) {
  let saved;
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (text === null) return [];
    saved = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  return saved.filter((task) => task !== null && typeof task === 'object'
    && Number.isInteger(task.id)
    && typeof task.text === 'string' && task.text.trim() !== ''
    && typeof task.done === 'boolean');
}

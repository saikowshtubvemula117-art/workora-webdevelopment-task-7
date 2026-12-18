// tasks.js: the tasks as plain data, and every change you can make to them. It is the tasks.js of Day Board
// (task 3), finished, and it does not know React exists: each function takes the tasks and returns a new
// array, and never changes the one it was given. That is exactly what React state needs.
//
// A task is an object: { id: 3, text: 'Push the landing page', done: false }.

export const MAX_LENGTH = 120;
export const FILTERS = ['all', 'active', 'done'];

// The words of a task, tidied: spaces off both ends, every run of spaces inside made one. Throws an Error a
// person can read when nothing is left or when it is longer than MAX_LENGTH.
export function cleanText(text) {
  const clean = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (clean === '') throw new Error('Write a few words first.');
  if (clean.length > MAX_LENGTH) {
    throw new Error(`Keep it to ${MAX_LENGTH} characters: this one has ${clean.length}.`);
  }
  return clean;
}

// A new array with one more task at the end. Its id is one more than the largest so far, or 1.
export function addTask(tasks, text) {
  const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
  return [...tasks, { id, text: cleanText(text), done: false }];
}

export function toggleTask(tasks, id) {
  return tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
}

export function editTask(tasks, id, text) {
  const clean = cleanText(text);
  return tasks.map((task) => (task.id === id ? { ...task, text: clean } : task));
}

export function removeTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

export function clearDone(tasks) {
  return tasks.filter((task) => !task.done);
}

// 'all' gives every task, 'active' the ones not done, 'done' the done ones; anything else, every task.
export function filterTasks(tasks, filter) {
  if (filter === 'active') return tasks.filter((task) => !task.done);
  if (filter === 'done') return tasks.filter((task) => task.done);
  return [...tasks];
}

// The line under the list: 'No tasks yet', 'All done', '1 task left' or '4 tasks left'.
export function leftText(tasks) {
  if (tasks.length === 0) return 'No tasks yet';
  const left = tasks.filter((task) => !task.done).length;
  if (left === 0) return 'All done';
  return left === 1 ? '1 task left' : `${left} tasks left`;
}

// TaskItem.jsx: one task in the list.
export default function TaskItem({ task, onToggle, onDelete }) {
  const id = `task-${task.id}`;
  return (
    <li className={task.done ? 'task done' : 'task'}>
      <input
        type="checkbox"
        id={id}
        checked={task.done}
        onChange={() => onToggle(task.id)}
      />
      <label htmlFor={id}>{task.text}</label>
      <button
        type="button"
        className="delete"
        aria-label={`Delete: ${task.text}`}
        onClick={() => onDelete(task.id)}
      >
        Delete
      </button>
    </li>
  );
}

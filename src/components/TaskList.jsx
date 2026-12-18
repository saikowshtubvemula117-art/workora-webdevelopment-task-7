// TaskList.jsx: the tasks the filter lets through, one TaskItem each, or a message when there are none.
import TaskItem from './TaskItem.jsx';
import { filterTasks } from '../tasks.js';

const EMPTY = {
  all: 'Nothing here yet. Add your first task above.',
  active: 'Nothing left to do.',
  done: 'Nothing ticked off yet.',
};

export default function TaskList({ tasks, filter, onToggle, onDelete }) {
  const shown = filterTasks(tasks, filter);

  if (shown.length === 0) {
    return <p className="empty">{EMPTY[filter]}</p>;
  }

  return (
    <ul className="task-list">
      {shown.map((task) => (
        <TaskItem key={task.id} task={task} onToggle={onToggle} onDelete={onDelete} />
      ))}
    </ul>
  );
}

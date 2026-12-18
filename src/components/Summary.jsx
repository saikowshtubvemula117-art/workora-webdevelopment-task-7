// Summary.jsx: the line under the list, written for you as a model for the components you write. It gets
// its data as props, works out what to show with a function from tasks.js, and calls the function it was
// given when its button is clicked. It never changes the tasks itself: only App can.
import { leftText } from '../tasks.js';

export default function Summary({ tasks, onClearDone }) {
  const anyDone = tasks.some((task) => task.done);
  return (
    <footer className="board-foot">
      <p>{leftText(tasks)}</p>
      {anyDone && (
        <button type="button" className="link-button" onClick={onClearDone}>
          Clear done
        </button>
      )}
    </footer>
  );
}

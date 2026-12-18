// TaskForm.jsx: the box that adds a task. Its state belongs to it alone: the words in the box and the
// message under it. App hears about a task only once its words are good, through onAdd(text).
import { useState } from 'react';
import { MAX_LENGTH, cleanText } from '../tasks.js';

export default function TaskForm({ onAdd }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    let clean;
    try {
      clean = cleanText(text);
    } catch (err) {
      setError(err.message);
      return;
    }
    onAdd(clean);
    setText('');
    setError('');
  }

  return (
    <>
      <form className="new-task" onSubmit={handleSubmit}>
        <label htmlFor="task-text">New task</label>
        <div className="new-task-row">
          <input
            id="task-text"
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            aria-describedby="task-status"
            aria-invalid={error !== ''}
          />
          <button type="submit">Add</button>
        </div>
      </form>
      <p id="task-status" className="status" role="status">{error}</p>
    </>
  );
}

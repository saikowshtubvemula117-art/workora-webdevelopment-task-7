// FilterBar.jsx: the three buttons that choose which tasks show. App keeps the filter and passes it
// down as filter, with onChange to call when a button is pressed.
import { FILTERS } from '../tasks.js';

const LABELS = { all: 'All', active: 'Active', done: 'Done' };

export default function FilterBar({ filter, onChange }) {
  return (
    <div className="filters" role="group" aria-label="Show">
      {FILTERS.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === filter}
          onClick={() => onChange(name)}
        >
          {LABELS[name]}
        </button>
      ))}
    </div>
  );
}

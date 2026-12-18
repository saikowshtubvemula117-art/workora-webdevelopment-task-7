// main.jsx: where the app starts, written for you. index.html has an empty div with id="root"; this file
// asks React to draw the App component inside it. StrictMode adds extra checks while you develop (it runs
// some code twice on purpose, to bring mistakes out early); the build you publish leaves them out.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

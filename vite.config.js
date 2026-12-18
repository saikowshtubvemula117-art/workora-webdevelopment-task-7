// vite.config.js: Vite's settings, written for you. The React plugin lets Vite read JSX. base './' makes the
// links to the built files relative, so the build works at the top of a site (Netlify, Vercel) and in a
// folder of one (GitHub Pages).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
});

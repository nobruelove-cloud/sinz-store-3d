import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures assets (/models, /draco, JS/CSS) work on root domains
  // and GitHub Pages subpaths like /sinz-store-3d/.
  base: './',
});

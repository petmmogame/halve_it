import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [
    react(),
    // Client files are published with the post, so they ship without source
    // maps; the server keeps them so its error logs stay readable.
    devvit({ client: { build: { sourcemap: false } } }),
  ],
});

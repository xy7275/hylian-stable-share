import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const isSingle = mode === 'single';
  return {
    plugins: isSingle ? [viteSingleFile({ outputFileName: 'hylian-stable.html' })] : [],
    build: {
      outDir: isSingle ? 'offline' : 'dist',
      // The shareable HTML is tracked. Leave it intact if a build fails.
      emptyOutDir: !isSingle,
      target: 'es2022',
      // Browsers can cache Three.js across scene updates in the hosted build.
      rollupOptions: isSingle ? {} : { output: { manualChunks: { three: ['three'] } } },
      chunkSizeWarningLimit: 900,
    },
    server: {
      port: 5173,
      open: false,
    },
  };
});

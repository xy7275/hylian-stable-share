import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function renameSingleOutput() {
  return {
    name: 'rename-single-output',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist-single');
      const srcFile = path.join(outDir, 'index.html');
      const targetFile = path.join(outDir, 'hylian-stable.html');
      if (fs.existsSync(srcFile)) {
        if (fs.existsSync(targetFile)) fs.unlinkSync(targetFile);
        fs.renameSync(srcFile, targetFile);
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isSingle = mode === 'single';
  return {
    base: isSingle ? './' : '/',
    plugins: isSingle ? [viteSingleFile(), renameSingleOutput()] : [],
    build: {
      outDir: isSingle ? 'dist-single' : 'dist',
      emptyOutDir: true,
      target: 'es2022',
      assetsInlineLimit: isSingle ? 100000000 : 4096,
      // Browsers can cache Three.js across scene updates in the hosted build.
      rollupOptions: isSingle ? {} : { output: { manualChunks: { three: ['three'] } } },
      chunkSizeWarningLimit: isSingle ? 5000 : 900,
    },
    server: {
      port: 5173,
      open: false,
    },
  };
});

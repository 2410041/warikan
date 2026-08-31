import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// ロリポップの https://genshin.mond.jp/deploy/ 配下で公開するため base を設定。
// ルート直下(https://ドメイン/)で公開する場合は base: '/' に変更する。
export default defineConfig({
  plugins: [react()],
  base: '/deploy/',
  server: {
    proxy: {
      '/deploy/api': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/deploy/, ''),
      },
      '/deploy/uploads': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/deploy/, ''),
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import pkg from './package.json';
// 版本信息：package.json 的版本号 + 构建时的提交哈希与时间（UTC+8），在标题画面与设置页显示
const git = (cmd: string) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const hash = git('git rev-parse --short HEAD') || 'dev';
const built = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
// base 使用相对路径，GitHub Pages 任意仓库名下都能正确加载资源
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_HASH__: JSON.stringify(hash), __BUILD_TIME__: JSON.stringify(built) },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icon.svg', 'apple-touch-icon.png'],
    manifest: { name: '万古仙途', short_name: '万古仙途', description: '原创东方玄幻修仙RPG', lang: 'zh-CN', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#0b1114', theme_color: '#0b1114',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest}'], maximumFileSizeToCacheInBytes: 4e6, globIgnores: ['**/node_modules/**'] },
  })],
  test: { environment: 'node' },
} as any);

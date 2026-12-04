import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// base 使用相对路径，GitHub Pages 任意仓库名下都能正确加载资源
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icon.svg', 'apple-touch-icon.png'],
    manifest: { name: '万古仙途', short_name: '万古仙途', description: '原创东方玄幻修仙RPG', lang: 'zh-CN', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#0b1114', theme_color: '#0b1114',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest}'], maximumFileSizeToCacheInBytes: 4e6, globIgnores: ['**/node_modules/**'] },
  })],
  test: { environment: 'node' },
} as any);

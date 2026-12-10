// 游戏版本：构建时由 vite.config.ts 注入
declare const __APP_VERSION__: string, __BUILD_HASH__: string, __BUILD_TIME__: string;
export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const BUILD_HASH = typeof __BUILD_HASH__ === 'string' ? __BUILD_HASH__ : 'dev';
export const BUILD_TIME = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
/** 例：v1.0.0-alpha.2 · 581878d */
export const versionLabel = () => `v${VERSION} · ${BUILD_HASH}`;

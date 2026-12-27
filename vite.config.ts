import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // 어떤 하위 경로에 올려도 동작하도록 상대 경로를 쓴다
  base: './',
  // 작은 글꼴 조각이 CSS 안에 통째로 들어가 첫 로딩이 무거워지는 것을 막는다
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon-180x180.png', 'favicon.ico'],
      manifest: {
        name: '차곡차곡',
        short_name: '차곡차곡',
        description: '매달 할 일만 따라 하면 돈이 모이는 저축 플랜',
        lang: 'ko',
        display: 'standalone',
        theme_color: '#EEF3EC',
        background_color: '#EEF3EC',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 글꼴 조각은 수백 개라 미리 받지 않고, 실제로 쓰인 것만 캐시한다
        globPatterns: ['**/*.{js,css,html,png,ico,svg}'],
        runtimeCaching: [
          {
            urlPattern: /\.woff2?$/,
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 600 } },
          },
        ],
      },
    }),
  ],
})

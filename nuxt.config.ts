import tailwindcss from '@tailwindcss/vite'

// Ứng dụng chạy hoàn toàn ở phía trình duyệt (SPA, ssr: false) → `nuxt generate` ra file tĩnh,
// deploy được lên Cloudflare Pages / bất kỳ máy chủ tĩnh nào. Không có backend, không gọi API.
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: false },
  telemetry: false,

  // Các component UI của dự án là Vue component tự viết, được Nuxt auto-import từ app/components.
  // Không nạp shadcn-nuxt vì dự án không dùng module này; tránh lỗi quét nhầm README.md/index.
  modules: ['@vite-pwa/nuxt'],

  css: [
    // Geist (chữ chính) + Geist Mono (nhãn, số liệu): đóng gói cùng ứng dụng, không tải từ CDN nên dùng được offline
    '@fontsource-variable/geist',
    '@fontsource-variable/geist-mono',
    '~/assets/css/tailwind.css',
    '~/assets/css/theme.css',
  ],
  vite: { plugins: [tailwindcss()] },


  app: {
    head: {
      htmlAttrs: { lang: 'vi' },
      title: 'Lịch huấn luyện',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#FFF8E5' },
        { name: 'description', content: 'Xem lịch học, thời khóa biểu, quản lý lớp và ghi nhận kiểm tra từ file Excel lịch huấn luyện.' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Lịch học' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      ],
      script: [
        {
          // đặt chế độ sáng/tối trước khi vẽ trang để không bị chớp
          innerHTML: `try{var d=document.documentElement,t=localStorage.getItem('lichhoc:theme')||'warm',z=localStorage.getItem('lichhoc:scale');if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark');if(t==='warm')d.classList.add('warm');if(z==='sm')d.style.fontSize='93.75%';else if(z==='lg')d.style.fontSize='112.5%'}catch(e){document.documentElement.classList.add('warm')}`,
          tagPosition: 'head',
        },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
      ],
    },
  },

  pwa: {
    // Explicit registration + precache keep every runtime dependency local after first load.
    registerType: 'autoUpdate',
    injectRegister: 'auto',
    includeAssets: [
      'favicon.ico',
      'favicon-32.png',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/icon-512-maskable.png',
      'icons/apple-touch-icon.png',
    ],
    manifest: {
      name: 'Lịch huấn luyện',
      short_name: 'Lịch học',
      description: 'Xem lịch học, quản lý lớp và ghi nhận kiểm tra từ file Excel — chạy offline.',
      lang: 'vi',
      display: 'standalone',
      orientation: 'any',
      start_url: '/',
      scope: '/',
      theme_color: '#C51F32',
      background_color: '#FFF8E5',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // The generated SPA entry and all chunks/styles/fonts/icons must be precached.
      navigateFallback: '/index.html',
      // Nuxt's Vercel static preset may emit HTML after Workbox's glob scan. Add
      // the app shell explicitly so navigation fallback is guaranteed to be
      // precached. Commit SHA invalidates it on each Vercel deployment; npm's
      // package version is the deterministic local fallback.
      additionalManifestEntries: [
        {
          url: '/index.html',
          revision: process.env.VERCEL_GIT_COMMIT_SHA || process.env.npm_package_version || '0.5.16',
        },
      ],
      globPatterns: ['**/*.{js,mjs,css,html,png,svg,ico,webmanifest,json,txt,woff,woff2,ttf,webp,jpg,jpeg,avif,wasm}'],
      // Cache các chunk lớn (ví dụ thư viện xử lý Excel) thay vì âm thầm bỏ qua do ngưỡng quá thấp.
      maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
    },
    // Keep the dev server free of a self-destroying SW; test offline against the production
    // static build with `npm run generate` + `npm run preview:offline`.
    devOptions: { enabled: false },
  },
})

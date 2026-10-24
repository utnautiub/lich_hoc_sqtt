import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('PWA config precaches the SPA, code, styles, fonts and icons for offline use', async () => {
  const config = await read('../nuxt.config.ts')
  assert.match(config, /registerType:\s*'autoUpdate'/)
  assert.match(config, /navigateFallback:\s*'\/index\.html'/)
  assert.match(config, /additionalManifestEntries:\s*\[/)
  assert.match(config, /url:\s*'\/index\.html'/)
  assert.match(config, /VERCEL_GIT_COMMIT_SHA/)
  assert.match(config, /maximumFileSizeToCacheInBytes:\s*20\s*\*\s*1024\s*\*\s*1024/)
  assert.match(config, /globPatterns:\s*\['\*\*\/\*\.\{js,mjs,css,html,png,svg,ico,webmanifest,json,txt,woff,woff2,ttf,webp,jpg,jpeg,avif,wasm\}'\]/)
  assert.match(config, /includeAssets:/)
  assert.match(config, /cleanupOutdatedCaches:\s*true/)
  const buildCheck = await read('../scripts/check-offline-build.mjs')
  assert.match(buildCheck, /index\.html.*precache|precache.*index\.html/i)
  assert.match(buildCheck, /manifest\.webmanifest/)
  assert.match(buildCheck, /\.vercel\/output\/static/)
  assert.match(buildCheck, /process\.env\.VERCEL/)
})

test('Excel files are read locally, with no network upload request', async () => {
  const reader = await read('../app/utils/excel-reader.ts')
  assert.match(reader, /await file\.arrayBuffer\(\)/)
  assert.match(reader, /XLSX\.read\(buf/)
  assert.doesNotMatch(reader, /\bfetch\s*\(|XMLHttpRequest|axios\./)
})

test('offline preview server and all icon variants are present', async () => {
  const pkg = JSON.parse(await read('../package.json')) as { scripts?: Record<string, string> }
  assert.equal(pkg.scripts?.['preview:offline'], 'node scripts/serve-static.mjs')
  await access(new URL('../scripts/serve-static.mjs', import.meta.url))
  await access(new URL('../scripts/check-offline-build.mjs', import.meta.url))
  for (const path of [
    '../public/favicon.ico', '../public/favicon-32.png', '../public/icons/icon-192.png',
    '../public/icons/icon-512.png', '../public/icons/icon-512-maskable.png', '../public/icons/apple-touch-icon.png',
  ]) await access(new URL(path, import.meta.url))
})


test('offline preparation action registers/updates the worker and verifies precache before success', async () => {
  const composable = await read('../app/composables/useInstall.ts')
  assert.match(composable, /async function prepareOffline\(/)
  assert.match(composable, /navigator\.serviceWorker\.register\('\/sw\.js'/)
  assert.match(composable, /registration\.update\(\)/)
  assert.match(composable, /inspectOfflineCache\(\)/)
  assert.match(composable, /hasShell/)
  assert.match(composable, /cacheProgress/)
  assert.match(composable, /mất mạng và ứng dụng chưa có cache đầy đủ/)

  const settings = await read('../app/components/SettingsPanel.vue')
  const upload = await read('../app/components/UploadPanel.vue')
  for (const component of [settings, upload]) {
    assert.match(component, /Chuẩn bị dùng offline/)
    assert.match(component, /install\.prepareOffline\(\)/)
    assert.match(component, /install\.cacheMessage\.value/)
    assert.match(component, /role="progressbar"/)
  }
})

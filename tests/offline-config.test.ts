import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('PWA config precaches the SPA, code, styles, fonts and icons for offline use', async () => {
  const config = await read('../nuxt.config.ts')
  assert.match(config, /registerType:\s*'autoUpdate'/)
  assert.match(config, /navigateFallback:\s*'\/'/)
  assert.match(config, /maximumFileSizeToCacheInBytes:\s*5\s*\*\s*1024\s*\*\s*1024/)
  assert.match(config, /globPatterns:\s*\['\*\*\/\*\.\{js,mjs,css,html,png,svg,ico,webmanifest,json,txt,woff,woff2,ttf,webp,jpg,jpeg,avif,wasm\}'\]/)
  assert.match(config, /includeAssets:/)
})

test('Excel files are read locally, with no network upload request', async () => {
  const reader = await read('../app/utils/excel-reader.ts')
  assert.match(reader, /await file\.arrayBuffer\(\)/)
  assert.match(reader, /XLSX\.read\(buf/)
  assert.doesNotMatch(reader, /\bfetch\s*\(|XMLHttpRequest|axios\./)
})

test('offline preview server and all icon variants are present', async () => {
  const pkg = JSON.parse(await read('../package.json')) as { scripts?: Record<string, string> }
  assert.equal(pkg.scripts?.['preview:offline'], 'node scripts/serve-static.mjs .output/public')
  await access(new URL('../scripts/serve-static.mjs', import.meta.url))
  for (const path of [
    '../public/favicon.ico', '../public/favicon-32.png', '../public/icons/icon-192.png',
    '../public/icons/icon-512.png', '../public/icons/icon-512-maskable.png', '../public/icons/apple-touch-icon.png',
  ]) await access(new URL(path, import.meta.url))
})

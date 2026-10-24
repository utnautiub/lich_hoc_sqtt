#!/usr/bin/env node
/** Validate the generated PWA shell before deploying it. Prevents shipping an app with no offline entry. */
import { access, readFile, stat } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'

/**
 * Nuxt normally writes `nuxt generate` to .output/public, but Vercel's build
 * environment can select Nitro's Vercel preset and emit the same static files
 * to .vercel/output/static. Prefer the Vercel Output API directory on Vercel,
 * and keep .output/public as the default for local builds. An explicit CLI
 * argument always wins.
 */
const requestedRoot = process.argv[2]
const candidates = requestedRoot
  ? [resolve(requestedRoot)]
  : process.env.VERCEL
    ? [resolve('.vercel/output/static'), resolve('.output/public'), resolve('dist')]
    : [resolve('.output/public'), resolve('.vercel/output/static'), resolve('dist')]

let root = ''
for (const candidate of candidates) {
  try {
    await access(join(candidate, 'index.html'))
    root = candidate
    break
  } catch { /* Try the next known Nuxt/Vercel static output directory. */ }
}

if (!root) {
  console.error('[offline-check] Không tìm thấy index.html trong thư mục đầu ra nào:')
  for (const candidate of candidates) console.error(`  - ${candidate}`)
  console.error('[offline-check] Hãy kiểm tra đầu ra của nuxt generate trước khi triển khai.')
  process.exit(1)
}

const required = ['index.html', 'sw.js', 'manifest.webmanifest']
for (const relative of required) {
  try {
    await access(join(root, relative))
  } catch {
    console.error(`[offline-check] Thiếu ${join(root, relative)}. Đã tìm thấy trang chính nhưng thiếu tài nguyên PWA bắt buộc.`)
    process.exit(1)
  }
}

const html = await readFile(join(root, 'index.html'), 'utf8')
const sw = await readFile(join(root, 'sw.js'), 'utf8')
const manifest = JSON.parse(await readFile(join(root, 'manifest.webmanifest'), 'utf8'))

// Workbox minifies the manifest differently across versions (and may remove
// leading slashes), so do not rely on one exact object-literal shape. The SW
// must contain the fallback URL and a separate explicit precache entry.
const indexOccurrences = sw.match(/index\.html/g)?.length ?? 0
if (indexOccurrences < 2) {
  console.error('[offline-check] Service Worker chưa có đủ hai tham chiếu index.html (navigation fallback + mục precache tường minh).')
  console.error('[offline-check] Kiểm tra additionalManifestEntries trong nuxt.config.ts và đầu ra PWA trước khi deploy.')
  process.exit(1)
}
if (!/(precacheAndRoute|precache)/i.test(sw)) {
  console.error('[offline-check] Không tìm thấy logic precache trong sw.js.')
  process.exit(1)
}
if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
  console.error('[offline-check] manifest.webmanifest không khai báo icon.')
  process.exit(1)
}
for (const icon of manifest.icons) {
  if (typeof icon.src !== 'string' || !icon.src.startsWith('/')) continue
  try { await access(join(root, icon.src.replace(/^\/+/, ''))) } catch {
    console.error(`[offline-check] Thiếu icon PWA: ${icon.src}`)
    process.exit(1)
  }
}

// Check local JS/CSS/font references in the shell exist in the generated output.
const referenced = new Set()
for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)) {
  const raw = match[1]
  if (!raw.startsWith('/') || raw.startsWith('//')) continue
  const path = decodeURIComponent(raw.split(/[?#]/, 1)[0]).replace(/^\/+/, '')
  if (!path || extname(path) === '.html' && path === 'index.html') continue
  referenced.add(path)
}
const missing = []
for (const path of referenced) {
  try { await access(join(root, path)) } catch { missing.push(path) }
}
if (missing.length) {
  console.error('[offline-check] Có tài nguyên cục bộ bị thiếu:', missing.join(', '))
  process.exit(1)
}

const swSize = (await stat(join(root, 'sw.js'))).size
console.log(`[offline-check] OK: index.html, sw.js (${swSize} bytes), manifest và ${referenced.size} tham chiếu tài nguyên cục bộ đã được kiểm tra.`)
console.log('[offline-check] Kiểm tra này xác nhận bản build có offline shell; vẫn cần mở bản deploy qua HTTPS/localhost một lần có mạng để Service Worker cache vào trình duyệt.')

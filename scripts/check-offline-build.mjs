#!/usr/bin/env node
/** Validate the generated PWA shell before deploying it. Prevents shipping an app with no offline entry. */
import { access, readFile, stat } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'

const root = resolve(process.argv[2] ?? '.output/public')
const required = ['index.html', 'sw.js', 'manifest.webmanifest']
for (const relative of required) {
  try {
    await access(join(root, relative))
  } catch {
    console.error(`[offline-check] Thiếu ${join(root, relative)}. Bản generate chưa sẵn sàng để dùng ngoại tuyến.`)
    process.exit(1)
  }
}

const html = await readFile(join(root, 'index.html'), 'utf8')
const sw = await readFile(join(root, 'sw.js'), 'utf8')
const manifest = JSON.parse(await readFile(join(root, 'manifest.webmanifest'), 'utf8'))

if (!/\{\s*url\s*:\s*["']\/?index\.html["']/.test(sw)) {
  console.error('[offline-check] Không thấy mục index.html trong danh sách precache của Service Worker; trang chính có thể báo “You’re offline” khi mở lại.')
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

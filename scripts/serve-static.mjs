#!/usr/bin/env node
// Minimal static server for testing the generated PWA on localhost without installing another package.
import { createServer } from 'node:http'
import { access, readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'

const requestedRoot = process.argv[2]
const candidates = requestedRoot
  ? [resolve(requestedRoot)]
  : process.env.VERCEL
    ? [resolve('.vercel/output/static'), resolve('.output/public'), resolve('dist')]
    : [resolve('.output/public'), resolve('.vercel/output/static'), resolve('dist')]
let root = ''
for (const candidate of candidates) {
  try {
    await access(resolve(candidate, 'index.html'))
    root = candidate
    break
  } catch { /* Try the next known static output directory. */ }
}
if (!root) {
  console.error('Không tìm thấy index.html. Đã kiểm tra các thư mục đầu ra:')
  for (const candidate of candidates) console.error(`  - ${resolve(candidate)}`)
  console.error('Hãy chạy npm run generate trước.')
  process.exit(1)
}

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
}

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method ?? 'GET')) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed')
    return
  }
  try {
    const url = new URL(req.url ?? '/', 'http://localhost:4173')
    let pathname = decodeURIComponent(url.pathname)
    if (pathname.includes('\0')) throw new Error('Invalid path')
    let file = resolve(root, `.${pathname}`)
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Path outside static root')

    try {
      const info = await stat(file)
      if (info.isDirectory()) file = resolve(file, 'index.html')
      await access(file)
    } catch {
      // SPA navigation fallback: asset requests still return 404 instead of HTML.
      const acceptsHtml = (req.headers.accept ?? '').includes('text/html')
      if (!acceptsHtml || extname(pathname)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Not found')
        return
      }
      file = resolve(root, 'index.html')
    }

    const body = await readFile(file)
    const extension = extname(file).toLowerCase()
    const noCache = extension === '.html' || pathname.startsWith('/icons/') || pathname.startsWith('/favicon') || /(^|\/)sw\.js$/.test(pathname) || /workbox.*\.js$/.test(pathname) || pathname.endsWith('manifest.webmanifest')
    res.writeHead(200, {
      'Content-Type': types[extension] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') res.end()
    else res.end(body)
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request')
  }
})

const port = Number(process.env.PORT ?? 4173)
server.listen(port, '0.0.0.0', () => console.log(`PWA static preview: http://localhost:${port}\nFolder: ${root}\nDùng Ctrl+C để dừng.`))

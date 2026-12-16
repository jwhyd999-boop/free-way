/* A tiny static server for the built app.
   It mirrors what the Android shell does (MiniServer): serve a file if it
   exists, otherwise fall back to index.html so a hash route still boots.
   Used by the e2e run, so the tests exercise the same serving model as the APK. */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const port = Number(process.argv[2] ?? 4173)
const root = process.argv[3] ?? 'dist'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
}

const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type })
  res.end(body)
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '')
  if (path === '/' || path === '\\') path = '/index.html'

  const file = join(root, path)
  try {
    const s = await stat(file)
    if (s.isFile()) {
      const body = await readFile(file)
      return send(res, 200, body, MIME[extname(file)] ?? 'application/octet-stream')
    }
  } catch {
    /* not a file: fall through to the shell */
  }
  try {
    const body = await readFile(join(root, 'index.html'))
    return send(res, 200, body, MIME['.html'])
  } catch {
    return send(res, 404, 'not found')
  }
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`serving ${root} on http://127.0.0.1:${port}\n`)
})

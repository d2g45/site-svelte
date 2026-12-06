// Static server for the probes: serves a build directory with the MIME types the 3D scene needs,
// and falls back to index.html the way adapter-static's `fallback: 'index.html'` expects a host to.
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Keep these in step with static/.htaccess. A host that serves .bin as text corrupts the glTF
// buffer, and the scene fails with no console error, so the probes must not paper over it.
const types = {
  '.bin': 'model/gltf+binary',
  '.css': 'text/css',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
}

/** Serve `dir` on an ephemeral port. Returns the port and a close function. */
export function serve(dir) {
  const server = http
    .createServer((req, res) => {
      let file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://localhost').pathname))
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(dir, 'index.html')
      }
      res.writeHead(200, {
        'content-type': types[path.extname(file)] ?? 'application/octet-stream',
      })
      fs.createReadStream(file).pipe(res)
    })
    .listen(0)

  return { port: server.address().port, close: () => server.close() }
}

/**
 * Load Playwright from the repo whose build is under test, not from this repo. During a dependency
 * update the build comes from a worktree with a different lockfile, and it has to be checked with
 * that worktree's Playwright.
 */
export function loadPlaywright(root) {
  return createRequire(path.join(path.resolve(root), 'package.json'))('playwright')
}

/** Pull `--root <dir>` out of argv, defaulting to the repo this script lives in. */
export function parseRoot(argv) {
  const i = argv.indexOf('--root')
  if (i === -1) return { root: fileURLToPath(new URL('../..', import.meta.url)), rest: argv }
  return { root: argv[i + 1], rest: [...argv.slice(0, i), ...argv.slice(i + 2)] }
}

/**
 * Collect console warnings and errors, plus uncaught page errors. SwiftShader reports a GPU stall
 * on every ReadPixels; that is the software renderer talking, not the page, and it would bury the
 * warnings worth reading.
 */
export function watchForProblems(page) {
  const problems = []
  page.on('console', (m) => {
    if (['log', 'debug', 'info'].includes(m.type())) return
    if (m.text().includes('GPU stall')) return
    problems.push(`${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  return problems
}

// usage: node scripts/probes/umami.mjs <buildDir> [--root <repoRoot>]
//
// Checks that the analytics script is in the built page and carries a website id, without
// revealing the id: it prints a sha256 prefix, never the value. The raw attribute reaches this
// process but is only ever hashed, so the output is safe to paste into a PR or an issue.
//
// src/routes/+layout.svelte renders the script only when `!dev && PUBLIC_UMAMI_ID`, so this needs
// a production build made with that variable set. Against a build without it, `scripts` is 0.
import crypto from 'node:crypto'
import { loadPlaywright, parseRoot, serve } from './serve.mjs'

const { root, rest } = parseRoot(process.argv.slice(2))
const [dir] = rest

if (!dir) {
  console.error('usage: umami.mjs <buildDir> [--root <repoRoot>]')
  process.exit(1)
}

const { chromium } = loadPlaywright(root)
const server = serve(dir)

const browser = await chromium.launch()
const page = await browser.newPage()

// Stub the real script so the probe never calls out to the analytics host.
await page.route('https://cloud.umami.is/**', (r) =>
  r.fulfill({ body: '', contentType: 'text/javascript' }),
)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

await page.goto(`http://localhost:${server.port}/`)
await page.waitForSelector('meta[property="og:title"]', { state: 'attached', timeout: 15_000 })

const ids = await page.$$eval('script[src*="umami"]', (els) =>
  els.map((e) => e.getAttribute('data-website-id')),
)

const fingerprint = (v) => (v ? crypto.createHash('sha256').update(v).digest('hex').slice(0, 8) : v)

console.log(JSON.stringify({ scripts: ids.length, ids: ids.map(fingerprint), errors }))

await browser.close()
server.close()

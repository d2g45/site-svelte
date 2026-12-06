// usage: node scripts/probes/head-meta.mjs <buildDir> [--root <repoRoot>]
//
// Prints the rendered <head>: title, every meta tag, ld+json blocks and the canonical link. The
// tags come from svelte-meta-tags at runtime, so reading the built index.html doesn't show them.
//
// Two uses: catching a meta-tag regression after a dependency bump, and confirming a new deploy
// host serves the same head as the current one.
import { loadPlaywright, parseRoot, serve } from './serve.mjs'

const { root, rest } = parseRoot(process.argv.slice(2))
const [dir] = rest

if (!dir) {
  console.error('usage: head-meta.mjs <buildDir> [--root <repoRoot>]')
  process.exit(1)
}

const { chromium } = loadPlaywright(root)
const server = serve(dir)

const browser = await chromium.launch()
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

await page.goto(`http://localhost:${server.port}/`)
await page.waitForSelector('meta[property="og:title"]', { state: 'attached', timeout: 15_000 })

const tags = await page.$$eval('head > *', (els) =>
  els
    .filter(
      (e) =>
        /^(META|TITLE|SCRIPT)$/.test(e.tagName) &&
        (e.tagName !== 'SCRIPT' || e.type === 'application/ld+json'),
    )
    .map((e) =>
      e.tagName === 'META'
        ? `meta ${[...e.attributes].map((a) => `${a.name}=${a.value}`).join(' ')}`
        : `${e.tagName.toLowerCase()} ${e.textContent}`,
    ),
)
const canonical = await page.$$eval('link[rel=canonical]', (links) => links.map((l) => l.href))

console.log(
  [...tags, ...canonical.map((c) => `canonical ${c}`), ...errors.map((e) => `PAGEERROR ${e}`)].join(
    '\n',
  ),
)

await browser.close()
server.close()

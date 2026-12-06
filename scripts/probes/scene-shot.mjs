// usage: node scripts/probes/scene-shot.mjs <buildDir> <out.png> [--pointer] [--root <repoRoot>]
//
// Serves a build, waits for the glTF to load, and screenshots the 3D scene. With --pointer it also
// drags the mouse across the canvas first, so the shot shows the camera after it has been moved.
// Prints console warnings, page errors, and whether a Draco decoder was fetched.
//
// Nothing in `npm test` renders the scene, so this is the check for a three.js, Threlte or Vite
// bump: compare the shot against one taken from a build of main.
import { loadPlaywright, parseRoot, serve, watchForProblems } from './serve.mjs'

const { root, rest } = parseRoot(process.argv.slice(2))
const pointer = rest.includes('--pointer')
const [dir, out] = rest.filter((a) => a !== '--pointer')

if (!dir || !out) {
  console.error('usage: scene-shot.mjs <buildDir> <out.png> [--pointer] [--root <repoRoot>]')
  process.exit(1)
}

const { chromium } = loadPlaywright(root)
const server = serve(dir)

// SwiftShader gives software WebGL, so this runs headless and without a GPU.
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const problems = watchForProblems(page)

const gltf = page.waitForResponse((r) => r.url().includes('daniel-whole') && r.ok(), {
  timeout: 30_000,
})
const draco = page
  .waitForResponse((r) => r.url().includes('draco') && r.url().endsWith('.wasm'), {
    timeout: 30_000,
  })
  .then((r) => `draco ${r.status()} ${r.url()}`)
  .catch(() => 'draco wasm: none seen')

await page.goto(`http://localhost:${server.port}/`)
await gltf
problems.push(await draco)

// The scene fades in and the model settles well after the glTF response lands.
await page.waitForTimeout(6_000)
await page.mouse.move(640, 400)
if (pointer) {
  await page.mouse.move(150, 120, { steps: 20 })
  await page.waitForTimeout(3_000)
}

await page.screenshot({ path: out })
console.log(problems.join('\n') || '(no warnings or errors)')

await browser.close()
server.close()

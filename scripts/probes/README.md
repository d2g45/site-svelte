# Probes

Standalone checks for the things the test suite doesn't cover. `npm test` runs the unit tests and a
single Playwright test that asserts the `h1` is visible. Nothing renders the 3D scene, reads the
meta tags, or looks at the analytics script. These scripts do.

Use them for the manual checks in a [dependency update](../../CONTRIBUTING.md#manual-checks) and for
comparing a candidate deploy host against the current one. They aren't wired into `npm test` or CI:
each one needs a build, and the output is read by eye rather than asserted on. `head-meta.mjs` and
`umami.mjs` take a second or two; `scene-shot.mjs` takes about 25, most of it waiting for the scene
to settle.

## Running them

Build first, then point a probe at the build directory:

```sh
npm run build
node scripts/probes/scene-shot.mjs build /tmp/scene.png
node scripts/probes/head-meta.mjs build
node scripts/probes/umami.mjs build
```

Each probe serves the directory itself, with the MIME types from
[`static/.htaccess`](../../static/.htaccess) and the same `index.html` fallback the built site needs
from a host. It does not use `npm run preview`.

| Probe                                             | Prints                                                                                                                                                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scene-shot.mjs <buildDir> <out.png> [--pointer]` | a screenshot once the glTF has loaded, plus console warnings, page errors and whether a Draco decoder was fetched. `--pointer` drags the mouse across the canvas first, so the shot shows the camera after it moved. |
| `head-meta.mjs <buildDir>`                        | the rendered `<head>`: title, meta tags, `ld+json` and the canonical link. `svelte-meta-tags` adds these at runtime, so they aren't in the built `index.html`.                                                       |
| `umami.mjs <buildDir>`                            | whether the analytics script is present and has a website id, as a sha256 prefix. The id itself is never printed, so the output is safe to paste anywhere.                                                           |

`serve.mjs` holds the static server, the MIME map and the Playwright loader. It isn't a probe.

## `--root`

Every probe loads Playwright from this repo by default. Pass `--root <repoRoot>` to load it from
another checkout instead. That matters during a dependency update: the build under test comes from a
worktree with a different lockfile, and it should be driven by that worktree's Playwright.

```sh
node scripts/probes/scene-shot.mjs ../head-worktree/build /tmp/head.png --root ../head-worktree
```

## Notes

- `scene-shot.mjs` launches Chromium with SwiftShader, so WebGL works headless with no GPU. Shots
  are software-rendered and won't match a screenshot from your own browser; compare them only
  against other probe shots.
- `umami.mjs` needs a production build made with `PUBLIC_UMAMI_ID` set, because
  `src/routes/+layout.svelte` renders the script only when `!dev && PUBLIC_UMAMI_ID`. Without it,
  `scripts` is `0`, which is the correct result for that build rather than a failure.
- These were written during the 2026-10 dependency update and kept when the notes repo holding
  them was retired.

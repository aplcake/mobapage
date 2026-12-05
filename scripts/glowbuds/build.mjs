import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'vite'
import palette from '../../docs/asset-generation/preview/red-shell/glowbudsBackgroundPalette.json' with { type: 'json' }
import index from '../../docs/asset-generation/preview/red-shell/glowbudsTokenIndex.json' with { type: 'json' }

const source = import.meta.dirname
const out = join(source, '../../public/glowbuds')
const archive = join(source, 'pixels.tar.gz')
const template = readFileSync(join(source, 'page.html'), 'utf8')

// Original PNG bytes from the Abstract collection, named 1.png through 3333.png.
assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'),
  '51f0c8dd0704f67fcc7f2928a5f3ef9cd26fca3b22da8e2e947f7d509f207fc4')
mkdirSync(join(out, 'art'), { recursive: true })
mkdirSync(join(out, 'metadata'), { recursive: true })
execFileSync('tar', ['-xzf', archive, '-C', join(out, 'art')])

// A single lazy classic script works in opaque-origin, scripts-only NFT frames.
const [bundle] = await build({
  configFile: false,
  publicDir: false,
  envDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    lib: { entry: join(source, 'model.jsx'), name: 'Glowbud', formats: ['iife'] },
    outDir: out,
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: 'model-[hash].js' } },
  },
})
const modelScript = bundle.output.find((item) => item.isEntry).fileName
const metadataHash = createHash('sha256')

for (let id = 1; id <= 3333; id++) {
  const attributes = index.tokens[id].map(([trait_type, value]) => ({ trait_type, value }))
  const background = attributes.find((item) => item.trait_type === 'Background')
  const color = palette[background.value.toLowerCase()]
  assert.match(color, /^#[0-9a-f]{6}$/i)

  const token = JSON.stringify({ id, color, attributes }).replaceAll('<', '\\u003c')
  const html = template.replaceAll('__ID__', String(id)).replaceAll('__BG__', color)
    .replace('__JS__', modelScript).replace('__TOKEN__', () => token)
  writeFileSync(join(out, id + '.html'), html)

  // Preserve every original field byte-for-byte, including the final U+FFFD.
  const metadata = JSON.stringify({
    image: index.source.imageBase + id,
    name: 'Glowbud #' + id,
    description: 'There is always room to grow\uFFFD',
    attributes,
    animation_url: 'https://www.museumofbased.art/glowbuds/' + id + '.html',
  })
  metadataHash.update(metadata)
  writeFileSync(join(out, 'metadata', id + '.json'), metadata)
}

// SHA-256 of the complete verified JSON set, in ascending token order.
assert.equal(metadataHash.digest('hex'), 'c97610c5c38319dcd72a8ae666c56e4f2f905dafb5bc94a72e943e8bdb5453bc')

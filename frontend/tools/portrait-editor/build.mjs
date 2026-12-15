import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const result = await build({
  root, configFile: false, plugins: [react(), tailwind()],
  build: { write: false, assetsInlineLimit: () => true, modulePreload: false,
    rolldownOptions: { input: root + '/tools/portrait-editor/index.html' } },
})
const files = result.output
const html = files.find(f => f.fileName.endsWith('.html')).source
const js = files.find(f => f.type === 'chunk').code.replace(/<\/script/gi, '<\\/script')
const css = files.find(f => f.fileName.endsWith('.css')).source
await writeFile(process.argv[2] || 'portrait-editor.html', html
  .replace(/<script\b[^>]*src=[^>]+><\/script>/, '')
  .replace(/<link\b[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace('</body>', () => '<script type="module">' + js + '</script></body>'))

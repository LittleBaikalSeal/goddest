import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const base = '/goddess-demo/'

export default defineConfig({
  base,
  plugins: [
    {
      name: 'public-pages-snapshot',
      enforce: 'pre',
      transformIndexHtml() {
        return [
          { tag: 'meta', attrs: { name: 'robots', content: 'noindex,nofollow,noarchive' } },
          { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' } },
        ]
      },
      transform(code, id) {
        if (!id.startsWith(process.cwd() + '/src/') || !/\.tsx?$/.test(id)) return
        const imports = []
        if (/\bfetch\(/.test(code)) imports.push('demoFetch as fetch')
        if (id.endsWith('.tsx') && /<a\s/.test(code)) {
          imports.push('DemoLink')
          code = code.replace(/<a(?=\s)/g, '<DemoLink').replaceAll('</a>', '</DemoLink>')
        }
        if (code.includes('window.location.pathname')) imports.push('pagePath')
        if (code.includes('window.location.assign(')) imports.push('navigate')
        code = code.replaceAll('/api/v1/media/', base + 'media/')
          .replaceAll('window.location.pathname', 'pagePath')
          .replaceAll('window.location.assign(', 'navigate(')
        return (imports.length ? "import { " + imports.join(', ') + " } from '/demo'\n" : '') + code
      },
    },
    react(),
    tailwindcss(),
  ],
})

import { fileURLToPath } from 'node:url'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      input: [
        fileURLToPath(new URL('./index.html', import.meta.url)),
        fileURLToPath(new URL('./admin/index.html', import.meta.url)),
      ],
    },
  },
  server: {
    host: '127.0.0.1',
    fs: {
      allow: [searchForWorkspaceRoot(process.cwd()), fileURLToPath(new URL('../shared/', import.meta.url))],
    },
    allowedHosts: [
      'coastline-spiral-smoking.ngrok-free.dev',
    ],
    proxy: {
      '/api/booking': 'http://127.0.0.1:3001',
      '/api/admin': 'http://127.0.0.1:3001',
      '/api/contacts': 'http://127.0.0.1:3001',
      '/api/reviews': 'http://127.0.0.1:3001',
      '/api/works': 'http://127.0.0.1:3001',
    },
  },
})

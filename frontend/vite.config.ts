import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'DEV_')
  const apiTarget = env.DEV_API_TARGET || 'http://127.0.0.1:3001'

  return {
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        input: [
          fileURLToPath(new URL('./index.html', import.meta.url)),
          ...(process.env.PUBLIC_ONLY === '1' ? [] : [fileURLToPath(new URL('./admin/index.html', import.meta.url))]),
        ],
      },
    },
    server: {
      host: '127.0.0.1',
      port: env.DEV_PORT ? Number(env.DEV_PORT) : undefined,
      strictPort: Boolean(env.DEV_PORT),
      fs: {
        allow: [searchForWorkspaceRoot(process.cwd()), fileURLToPath(new URL('../shared/', import.meta.url))],
      },
      allowedHosts: env.DEV_LOCAL_ONLY === '1' ? [] : [
        'coastline-spiral-smoking.ngrok-free.dev',
      ],
      proxy: {
        '/api/booking': { target: apiTarget, changeOrigin: false },
        '/api/admin': apiTarget,
        '/api/v1': apiTarget,
      },
    },
  }
})

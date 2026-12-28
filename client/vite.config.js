import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const root = path.resolve(import.meta.dirname, '..')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '')
  const target = `http://127.0.0.1:${env.SERVER_PORT || 5000}`
  return {
    plugins: [react(), tailwindcss()],
    // One .env in the project root holds the settings for both the server and the website.
    envDir: root,
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': target, '/uploads': target, '/socket.io': { target, ws: true } },
    },
    build: { chunkSizeWarningLimit: 700 },
  }
})

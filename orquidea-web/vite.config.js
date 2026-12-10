import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { execSync } from 'child_process'
import { readFileSync } from 'fs'

// Versión visible en el pie de página: package.json + número de commits + fecha de compilación
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const git = cmd => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } }
const fechaBuild = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(git('git rev-list --count HEAD') || '0'),
    __APP_COMMIT__: JSON.stringify(git('git rev-parse --short HEAD')),
    __APP_FECHA__: JSON.stringify(fechaBuild),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})

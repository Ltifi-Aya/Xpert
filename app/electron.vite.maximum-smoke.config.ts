import { resolve } from 'path'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: resolve('tests/maximum-compression-smoke/main.ts')
      }
    }
  },
  preload: {
    build: {
      rollupOptions: {
        input: {
          'page-render': resolve('src/preload/page-render.ts')
        }
      }
    }
  },
  renderer: {
    build: {
      rollupOptions: {
        input: {
          'page-render': resolve('src/renderer/page-render.html')
        }
      }
    }
  }
})

import { resolve } from 'path'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: resolve('tests/standard-inventory-smoke/main.ts')
      }
    }
  }
})

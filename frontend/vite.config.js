import { defineConfig } from 'vite'
import { resolve } from 'path'
import { copyFileSync, mkdirSync, existsSync } from 'fs'

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  plugins: [
    {
      name: 'copy-evidence',
      closeBundle() {
        const src = resolve(__dirname, '../docs/evidence.json')
        const destDir = resolve(__dirname, 'dist')
        if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })
        copyFileSync(src, resolve(destDir, 'evidence.json'))
      },
    },
  ],
})

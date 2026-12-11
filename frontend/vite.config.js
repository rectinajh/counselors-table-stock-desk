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
      name: 'copy-json-assets',
      closeBundle() {
        const destDir = resolve(__dirname, 'dist')
        if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })
        const evidenceSrc = resolve(__dirname, '../docs/evidence.json')
        if (existsSync(evidenceSrc)) {
          copyFileSync(evidenceSrc, resolve(destDir, 'evidence.json'))
        }
        const addrSrc = resolve(__dirname, 'addresses.json')
        if (existsSync(addrSrc)) {
          copyFileSync(addrSrc, resolve(destDir, 'addresses.json'))
        }
      },
    },
  ],
})

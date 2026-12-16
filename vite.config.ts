/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './', // relative, so it works under github.io/<repo>/
  plugins: [react(), tailwindcss()],
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})

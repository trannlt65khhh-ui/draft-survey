import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/draft-survey/', // cấu hình cho GitHub Pages tại đường dẫn /draft-survey/
  build: { outDir: 'docs' },
})

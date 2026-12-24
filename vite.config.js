import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './', // đường dẫn tương đối, để trang chạy được cả khi nằm trong thư mục con như GitHub Pages
  build: { outDir: 'docs' },
})

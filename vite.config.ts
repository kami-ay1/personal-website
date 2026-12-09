import { defineConfig } from 'vite'

// 相对路径加载资源：本地开发与 GitHub Pages 的 /personal-website/ 子路径都能正常工作
export default defineConfig({
  base: './',
})

import { defineConfig } from 'vite';

// Đường dẫn tương đối để bản build chạy được ở bất kỳ thư mục nào trên máy chủ web.
export default defineConfig({ base: './', assetsInclude: ['**/*.glb'], build: { chunkSizeWarningLimit: 900 } });

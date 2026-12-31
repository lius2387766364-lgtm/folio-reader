import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (id.includes('pdfjs-dist')) return 'vendor-pdf';
          if (id.includes('mammoth')) return 'vendor-mammoth';
          if (id.includes('gsap')) return 'vendor-gsap';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (
            /[\\/](react-markdown|remark-|rehype-|unified|mdast-|hast-|micromark|dompurify|katex|highlight\.js)/.test(
              id
            )
          ) {
            return 'vendor-markdown';
          }
          if (id.includes('cytoscape')) return 'vendor-cytoscape';
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
});

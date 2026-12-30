import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react_vendor: ['react', 'react-dom', 'react-router-dom'],
          query_supabase: ['@tanstack/react-query', '@supabase/supabase-js'],
          forms_icons: ['react-hook-form', '@hookform/resolvers', 'zod', 'lucide-react'],
        },
      },
    },
  },
});

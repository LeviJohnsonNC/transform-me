import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: '@/integrations/supabase/client', replacement: resolve('tests/mobile/fakeSupabase.ts') },
      { find: '@', replacement: resolve('src') },
    ],
  },
  server: { host: '127.0.0.1', port: 4179, strictPort: true },
});

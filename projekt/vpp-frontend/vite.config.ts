import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // npm run dev: strona z Vite (port 5173), zapytania /api do serwera Javy
    // (java -jar vpp-app/target/vpp-app.jar --serve)
    proxy: {
      '/api': 'http://localhost:7070',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Three.js jest duże, ale wczytuje się osobno, po reszcie strony (React.lazy w DayView.tsx).
    chunkSizeWarningLimit: 1000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

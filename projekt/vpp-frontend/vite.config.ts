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
    // Duże biblioteki wczytują się dopiero ze swoim widokiem (React.lazy w App.tsx):
    // Three.js z makietą, ECharts z porównaniem strategii.
    chunkSizeWarningLimit: 1000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

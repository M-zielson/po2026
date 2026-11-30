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
    // Strona jest serwowana lokalnie z jara (bez internetu), więc ok. 750 kB JS (≈250 kB gzip),
    // w większości ECharts, jest akceptowalne. Scenę 3D (Three.js) warto ładować osobno:
    // React.lazy(() => import('./views/EstateView')).
    chunkSizeWarningLimit: 1000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

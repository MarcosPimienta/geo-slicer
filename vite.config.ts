import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// Cesium fetches workers and assets at runtime, outside the JS module graph.
export default defineConfig({
  define: { CESIUM_BASE_URL: JSON.stringify('/cesium/') },
  plugins: [
    react(),
    viteStaticCopy({
      targets: ['Workers', 'Assets', 'Widgets', 'ThirdParty'].map(folder => ({
        src: 'node_modules/cesium/Build/Cesium/' + folder,
        dest: 'cesium',
      })),
    }),
  ],
})

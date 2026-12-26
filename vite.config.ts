import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [react(), cloudflare()],
  resolve: {
    alias: {
      react: 'preact/compat',
      'react-dom/test-utils': 'preact/test-utils',
      'react-dom': 'preact/compat',
      'react-dom/client': 'preact/compat',
      'react/jsx-runtime': 'preact/jsx-runtime',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/preact')) return 'vendor-ui';
          if (id.includes('node_modules/canvas-confetti')) return 'vendor-confetti';
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
          if (id.includes('/src/shared/')) return 'game-shared';
          if (id.includes('HomeHub') || id.includes('FriendsDrawer')) return 'game-hub';
          if (id.includes('SudokuBoard') || id.includes('NumberPad') || id.includes('TacticalDeckBar') || id.includes('soundEngine')) {
            return 'game-board';
          }
          if (id.includes('CampaignMapView') || id.includes('ClassicView')) return 'game-solo-nav';
          if (id.includes('SoloGameView')) return 'game-solo';
          if (id.includes('/src/client/services/')) return 'game-services';
          if (id.includes('MultiplayerHub')) return 'game-mp-hub';
          if (id.includes('MultiplayerMatchView')) return 'game-mp-match';
        },
      },
    },
  },
});

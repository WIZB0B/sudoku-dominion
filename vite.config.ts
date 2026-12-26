import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [react(), cloudflare()],
  esbuild: {
    legalComments: 'none',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('node_modules/scheduler')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/framer-motion') || id.includes('node_modules/motion-')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/canvas-confetti')) return 'vendor-confetti';
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
          if (id.includes('/src/shared/')) return 'game-shared';
          if (id.includes('/src/client/services/')) return 'game-services';
          if (id.includes('ArcadePrimitives') || id.includes('TopNav')) return 'game-primitives';
          if (id.includes('HomeHub') || id.includes('FriendsDrawer') || id.includes('DeckArmoryView')) {
            return 'game-hub';
          }
          if (id.includes('SudokuBoard') || id.includes('NumberPad') || id.includes('TacticalDeckBar') || id.includes('soundEngine')) {
            return 'game-board';
          }
          if (id.includes('CampaignMapView') || id.includes('ClassicView')) return 'game-solo-nav';
          if (id.includes('SoloGameView')) return 'game-solo';
          if (id.includes('MultiplayerHub')) return 'game-mp-hub';
          if (id.includes('MultiplayerMatchView')) return 'game-mp-match';
        },
      },
    },
  },
});

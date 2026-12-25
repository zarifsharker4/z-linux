import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.zlinux.browser',
  appName: 'Z Linux',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#0b0f14',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;

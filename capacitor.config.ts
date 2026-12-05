import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kickboxing.arena',
  appName: 'Kickboxing Arena',
  webDir: 'dist',
  backgroundColor: '#0b1226',
  server: { androidScheme: 'https' },
  android: { allowMixedContent: false },
};
export default config;

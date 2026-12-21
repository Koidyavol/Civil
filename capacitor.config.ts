import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.koidyavol.civil',
  appName: 'Civil',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;

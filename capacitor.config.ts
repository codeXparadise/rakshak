export default {
  appId: 'com.rakshak.emergency',
  appName: 'RAKSHAK',
  webDir: 'web/dist',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0B0E14',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0B0E14',
      showSpinner: false,
    },
    Haptics: {
      enabled: true,
    },
  },
};

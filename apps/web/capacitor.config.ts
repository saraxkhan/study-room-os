/**
 * Capacitor wrapper configuration for wrapping the live Next.js web app into
 * Android (APK/AAB) and iOS (IPA) store builds without rewriting the editor, whiteboard, or LiveKit UI.
 *
 * Requires @capacitor/cli + platform packages only when running native builds locally/CI;
 * kept dependency-free in web workspace builds. See docs/mobile.md.
 */
const config = {
  appId: 'com.studyroomos.app',
  appName: 'Study Room OS',
  webDir: '.next',
  server: {
    url: process.env.CAPACITOR_SERVER_URL || 'http://10.0.2.2:3000',
    cleartext: !process.env.CAPACITOR_SERVER_URL?.startsWith('https://'),
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#0a0a0f',
      launchShowDuration: 1200,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;

import { requireNativeModule } from 'expo';

/**
 * Update this app with a downloaded APK. Android 12+ usually does it without asking; otherwise it shows its own
 * confirmation. Success closes the app. Resolves false when the user says no, rejects when Android refuses the file.
 */
export const install = (uri: string): Promise<boolean> => requireNativeModule('AppInstaller').install(uri);

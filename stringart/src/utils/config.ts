import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function getBackendUrl(): string {
  // 1. If explicit env variable is set and not pointing to localhost on native
  const envUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
  
  if (envUrl && (!envUrl.includes('localhost') || Platform.OS === 'web')) {
    return envUrl;
  }

  // 2. Dynamic LAN IP from Expo Metro server (works seamlessly on real Android & iOS phones)
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    return `http://${ip}:8000`;
  }

  // 3. Android Emulator fallback
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }

  return 'http://localhost:8000';
}

export const BACKEND_URL = getBackendUrl();

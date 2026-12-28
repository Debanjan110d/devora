import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

let handlerConfigured = false;

export function ensureNotificationHandler() {
  if (handlerConfigured) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false
      })
    });
    handlerConfigured = true;
  } catch {
    // Ignore on devices/emulators lacking Google Play notification services
  }
}

export async function registerForExpoPushAsync(mobileApi) {
  ensureNotificationHandler();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId;
  const tokenData = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const expoPushToken = tokenData?.data;
  if (expoPushToken && mobileApi) {
    await mobileApi.registerPushDevice(
      expoPushToken,
      Platform.OS === 'ios' ? 'ios' : 'android'
    );
  }
  return expoPushToken;
}

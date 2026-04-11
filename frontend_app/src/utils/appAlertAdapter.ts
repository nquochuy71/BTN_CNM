import { Alert, type AlertButton, type AlertOptions } from 'react-native';
import type { AppAlertAction, AppAlertOptions } from '@/src/types/appAlert';

type AppAlertHandler = (options: AppAlertOptions) => void;

let appAlertHandler: AppAlertHandler | null = null;

const mapButtonToAction = (button: AlertButton): AppAlertAction => {
  const mappedStyle = button.style === 'cancel'
    ? 'cancel'
    : button.style === 'destructive'
      ? 'destructive'
      : 'default';

  return {
    label: button.text || 'OK',
    style: mappedStyle,
    onPress: button.onPress,
  };
};

export const setAppAlertHandler = (handler: AppAlertHandler | null) => {
  appAlertHandler = handler;
};

export const appAlert = (
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertOptions
) => {
  if (!appAlertHandler) {
    Alert.alert(title, message, buttons, options);
    return;
  }

  appAlertHandler({
    title,
    message,
    type: 'info',
    dismissible: options?.cancelable ?? true,
    actions: Array.isArray(buttons) && buttons.length > 0
      ? buttons.map(mapButtonToAction)
      : [{ label: 'OK', style: 'primary' }],
  });
};

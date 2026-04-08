export type AppAlertType = 'info' | 'success' | 'warning' | 'error' | 'confirm';
export type AppAlertActionStyle = 'primary' | 'default' | 'cancel' | 'destructive';

export type AppAlertAction = {
  label: string;
  style?: AppAlertActionStyle;
  onPress?: () => void | Promise<void>;
};

export type AppAlertOptions = {
  title: string;
  message?: string;
  type?: AppAlertType;
  actions?: AppAlertAction[];
  dismissible?: boolean;
};

export type AppConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void | Promise<void>;
};

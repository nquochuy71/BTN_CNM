import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AppAlertModal from '@/src/components/alerts/AppAlertModal';
import { useAppPreferences } from '@/src/contexts/AppPreferencesContext';
import type { AppAlertAction, AppAlertOptions, AppConfirmOptions } from '@/src/types/appAlert';
import { setAppAlertHandler } from '@/src/utils/appAlertAdapter';

type AlertQueueItem = {
  id: number;
  payload: AppAlertOptions;
};

type AppAlertContextValue = {
  showAlert: (options: AppAlertOptions) => void;
  showConfirm: (options: AppConfirmOptions) => void;
  dismissAlert: () => void;
};

const AppAlertContext = createContext<AppAlertContextValue | null>(null);

const DEFAULT_OK_ACTION: AppAlertAction = {
  label: 'OK',
  style: 'primary',
};

const normalizeAlert = (options: AppAlertOptions): AppAlertOptions => {
  const normalizedActions = options.actions?.length ? options.actions : [DEFAULT_OK_ACTION];

  return {
    type: options.type ?? 'info',
    dismissible: options.dismissible ?? true,
    ...options,
    actions: normalizedActions,
  };
};

export function AppAlertProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useAppPreferences();
  const idRef = useRef(0);
  const [queue, setQueue] = useState<AlertQueueItem[]>([]);
  const [activeItem, setActiveItem] = useState<AlertQueueItem | null>(null);

  const enqueue = useCallback((options: AppAlertOptions) => {
    idRef.current += 1;
    const item: AlertQueueItem = {
      id: idRef.current,
      payload: normalizeAlert(options),
    };

    setQueue((previous) => [...previous, item]);
  }, []);

  useEffect(() => {
    setAppAlertHandler((options) => {
      enqueue(options);
    });

    return () => {
      setAppAlertHandler(null);
    };
  }, [enqueue]);

  useEffect(() => {
    if (activeItem || queue.length === 0) {
      return;
    }

    setActiveItem(queue[0]);
    setQueue((previous) => previous.slice(1));
  }, [activeItem, queue]);

  const showAlert = useCallback((options: AppAlertOptions) => {
    enqueue(options);
  }, [enqueue]);

  const showConfirm = useCallback((options: AppConfirmOptions) => {
    enqueue({
      title: options.title,
      message: options.message,
      type: 'confirm',
      dismissible: false,
      actions: [
        {
          label: options.cancelLabel ?? 'Cancel',
          style: 'cancel',
          onPress: options.onCancel,
        },
        {
          label: options.confirmLabel ?? 'OK',
          style: options.destructive ? 'destructive' : 'primary',
          onPress: options.onConfirm,
        },
      ],
    });
  }, [enqueue]);

  const dismissAlert = useCallback(() => {
    setActiveItem(null);
  }, []);

  const handleAction = useCallback((action: AppAlertAction) => {
    setActiveItem(null);
    if (!action.onPress) {
      return;
    }

    Promise.resolve(action.onPress()).catch((error) => {
      console.warn('[AppAlert] action callback failed', error);
    });
  }, []);

  const value = useMemo<AppAlertContextValue>(
    () => ({
      showAlert,
      showConfirm,
      dismissAlert,
    }),
    [dismissAlert, showAlert, showConfirm]
  );

  return (
    <AppAlertContext.Provider value={value}>
      {children}
      <AppAlertModal
        visible={!!activeItem}
        alert={activeItem?.payload ?? null}
        theme={theme}
        onAction={handleAction}
        onDismiss={dismissAlert}
      />
    </AppAlertContext.Provider>
  );
}

export function useAppAlertContext() {
  const context = useContext(AppAlertContext);
  if (!context) {
    throw new Error('useAppAlertContext must be used inside AppAlertProvider');
  }
  return context;
}

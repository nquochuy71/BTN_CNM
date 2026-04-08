import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { AppAlertAction, AppAlertOptions, AppAlertType } from '@/src/types/appAlert';

type ThemeMode = 'light' | 'dark';

type AppAlertModalProps = {
  visible: boolean;
  theme: ThemeMode;
  alert: AppAlertOptions | null;
  onAction: (action: AppAlertAction) => void;
  onDismiss: () => void;
};

const getTypeVisual = (type: AppAlertType, theme: ThemeMode) => {
  const dark = theme === 'dark';

  switch (type) {
    case 'success':
      return { icon: 'checkmark-circle', color: dark ? '#4ade80' : '#16a34a' };
    case 'warning':
      return { icon: 'warning', color: dark ? '#fbbf24' : '#d97706' };
    case 'error':
      return { icon: 'close-circle', color: dark ? '#f87171' : '#dc2626' };
    case 'confirm':
      return { icon: 'help-circle', color: dark ? '#93c5fd' : '#2563eb' };
    case 'info':
    default:
      return { icon: 'information-circle', color: dark ? '#60a5fa' : '#2563eb' };
  }
};

export default function AppAlertModal({ visible, theme, alert, onAction, onDismiss }: AppAlertModalProps) {
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 170,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 9,
          tension: 130,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    opacityAnim.setValue(0);
    scaleAnim.setValue(0.94);
  }, [opacityAnim, scaleAnim, visible]);

  const actions = useMemo(() => {
    if (!alert?.actions?.length) {
      return [{ label: 'OK', style: 'primary' } as AppAlertAction];
    }
    return alert.actions;
  }, [alert?.actions]);

  if (!alert) {
    return null;
  }

  const dark = theme === 'dark';
  const type = alert.type ?? 'info';
  const visual = getTypeVisual(type, theme);
  const isVerticalActions = actions.length > 2;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        if (alert.dismissible !== false) {
          onDismiss();
        }
      }}
    >
      <Pressable
        style={[styles.overlay, { backgroundColor: dark ? 'rgba(0,0,0,0.62)' : 'rgba(15,23,42,0.3)' }]}
        onPress={() => {
          if (alert.dismissible !== false) {
            onDismiss();
          }
        }}
      >
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: dark ? '#111b28' : '#ffffff',
              borderColor: dark ? '#263447' : '#e2e8f0',
              opacity: opacityAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Pressable style={styles.content} onPress={() => {}}>
            <View style={styles.iconWrap}>
              <Ionicons name={visual.icon as any} size={28} color={visual.color} />
            </View>

            <Text style={[styles.title, { color: dark ? '#e6edf6' : '#0f172a' }]}>{alert.title}</Text>

            {alert.message ? (
              <Text style={[styles.message, { color: dark ? '#a8b7c9' : '#475569' }]}>{alert.message}</Text>
            ) : null}

            <View style={[styles.actionsWrap, isVerticalActions && styles.actionsWrapVertical]}>
              {actions.map((action, index) => {
                const style = action.style ?? 'default';
                const key = `${action.label}-${index}`;
                const isPrimary = style === 'primary';
                const isCancel = style === 'cancel';
                const isDestructive = style === 'destructive';

                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.86}
                    style={[
                      styles.actionButton,
                      isVerticalActions ? styles.actionButtonVertical : styles.actionButtonHorizontal,
                      isVerticalActions && styles.actionButtonVertical,
                      isVerticalActions && index > 0 && styles.actionButtonVerticalSpacing,
                      {
                        backgroundColor: isPrimary
                          ? '#1e7bfd'
                          : isDestructive
                            ? (dark ? '#7f1d1d' : '#fee2e2')
                            : (dark ? '#1a2635' : '#f1f5f9'),
                        borderColor: dark ? '#2b3a4c' : '#dbe3ee',
                      },
                    ]}
                    onPress={() => {
                      onAction(action);
                    }}
                  >
                    <Text
                      style={[
                        styles.actionText,
                        {
                          color: isPrimary
                            ? '#ffffff'
                            : isDestructive
                              ? (dark ? '#fca5a5' : '#b91c1c')
                              : isCancel
                                ? (dark ? '#c9d4df' : '#334155')
                                : (dark ? '#dbe7f4' : '#0f172a'),
                        },
                      ]}
                    >
                      {action.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  content: {
    width: '100%',
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 14,
  },
  actionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  actionsWrapVertical: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  actionButton: {
    minHeight: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  actionButtonHorizontal: {
    flex: 1,
    marginHorizontal: 5,
  },
  actionButtonVertical: {
    width: '100%',
  },
  actionButtonVerticalSpacing: {
    marginTop: 10,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

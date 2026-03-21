import React from 'react';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  useColorScheme,
  AlertButton,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type PostMenuAction = 'view-detail' | 'edit' | 'delete' | 'report';

interface PostMoreMenuProps {
  postId: string;
  isOwnPost: boolean;
  onAction?: (action: PostMenuAction) => void;
  onDelete?: (postId: string) => Promise<void>;
  onEdit?: (postId: string) => void;
  onReport?: (postId: string) => void;
  isDeleting?: boolean;
}

export const PostMoreMenu = React.forwardRef<
  { show: () => void; hide: () => void },
  PostMoreMenuProps
>(
  (
    {
      postId,
      isOwnPost,
      onAction,
      onDelete,
      onEdit,
      onReport,
      isDeleting = false,
    },
    ref
  ) => {
    const sheetRef = React.useRef<any>(null);

    React.useImperativeHandle(ref, () => ({
      show: () => {
        if (Platform.OS === 'ios') {
          showIOSMenu();
        } else {
          showAndroidMenu();
        }
      },
      hide: () => {
        // No need to hide on iOS - it dismisses automatically
      },
    }));

    const handleDeletePress = async () => {
      Alert.alert(
        'Xoá bài viết',
        'Bạn có chắc muốn xoá bài viết này? Hành động này không thể được hoàn tác.',
        [
          {
            text: 'Huỷ',
            onPress: () => {},
            style: 'cancel',
          },
          {
            text: 'Xoá',
            onPress: async () => {
              try {
                await onDelete?.(postId);
                onAction?.('delete');
              } catch (error) {
                Alert.alert('Lỗi', 'Không thể xoá bài viết. Vui lòng thử lại.');
              }
            },
            style: 'destructive',
          },
        ] as AlertButton[]
      );
    };

    const showAndroidMenu = () => {
      const androidOptions: AlertButton[] = [
        {
          text: 'Xem chi tiết',
          onPress: () => {
            onAction?.('view-detail');
          },
          style: 'default',
        },
      ];

      if (isOwnPost) {
        androidOptions.push({
          text: 'Chỉnh sửa',
          onPress: () => {
            onEdit?.(postId);
            onAction?.('edit');
          },
          style: 'default',
        });

        androidOptions.push({
          text: 'Xoá',
          onPress: handleDeletePress,
          style: 'destructive',
        });
      } else {
        androidOptions.push({
          text: 'Báo cáo',
          onPress: () => {
            onReport?.(postId);
            onAction?.('report');
          },
          style: 'default',
        });
      }

      androidOptions.push({
        text: 'Huỷ',
        style: 'cancel',
      });

      Alert.alert('Tuỳ chọn bài viết', undefined, androidOptions);
    };

    const iosOptions = ['Huỷ'];
    iosOptions.push('Xem chi tiết');

    if (isOwnPost) {
      iosOptions.push('Chỉnh sửa');
      iosOptions.push('Xoá');
    } else {
      iosOptions.push('Báo cáo');
    }

    const cancelButtonIndex = 0;
    const destructiveButtonIndex = isOwnPost ? iosOptions.indexOf('Xoá') : -1;

    const showIOSMenu = () => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: iosOptions,
          cancelButtonIndex,
          destructiveButtonIndex,
          userInterfaceStyle: 'dark',
        },
        (buttonIndex: number) => {
          if (buttonIndex === cancelButtonIndex) {
            return;
          }

          const actionMap: { [key: number]: PostMenuAction | null } = {
            1: 'view-detail', // Always first action
          };

          if (isOwnPost) {
            actionMap[2] = 'edit';
            actionMap[3] = 'delete';
          } else {
            actionMap[2] = 'report';
          }

          const action = actionMap[buttonIndex];

          if (action === 'delete') {
            handleDeletePress();
          } else if (action === 'edit') {
            onEdit?.(postId);
            onAction?.('edit');
          } else if (action === 'report') {
            onReport?.(postId);
            onAction?.('report');
          } else if (action === 'view-detail') {
            onAction?.('view-detail');
          }
        }
      );
    };

    // Return null since we're using imperative methods
    return null;
  }
);

PostMoreMenu.displayName = 'PostMoreMenu';

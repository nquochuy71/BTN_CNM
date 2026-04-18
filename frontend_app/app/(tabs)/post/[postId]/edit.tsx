import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  NativeSyntheticEvent,
  Modal,
  TextInputSelectionChangeEventData,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuthStore } from '@/src/store/useAuthStore';
import { useFeedStore } from '@/src/store/useFeedStore';
import { userService } from '@/src/services/userService';
import { hashtagService, HashtagSearchItem } from '@/src/services/hashtagService';
import { uploadService } from '@/src/services/uploadService';
import { postService } from '@/src/services/postService';
import { MediaItem, Post } from '@/src/types/post';
import * as ImageManipulator from 'expo-image-manipulator';

type PrivacyOption = 'PUBLIC' | 'FRIEND' | 'PRIVATE';
type PostPermissionKey = 'allowComments' | 'allowShares' | 'allowReactions';

type LocalMedia = {
  id: string;
  uri: string;
  mediaType: 'IMAGE' | 'VIDEO';
  publicId?: string;
  isUploaded?: boolean;
  width?: number;
  height?: number;
  duration?: number;
  mimeType?: string;
  fileName?: string;
};

type MentionUser = {
  _id?: string;
  username: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
};

const PRIVACY_OPTIONS: Array<{ key: PrivacyOption; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: 'PUBLIC', label: 'PUBLIC', icon: 'earth-outline' },
  { key: 'FRIEND', label: 'FRIEND', icon: 'people-outline' },
  { key: 'PRIVATE', label: 'PRIVATE', icon: 'lock-closed-outline' },
];

const POST_PERMISSION_OPTIONS: Array<{
  key: PostPermissionKey;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    key: 'allowComments',
    label: 'Cho phép bình luận',
    description: 'Người khác có thể bình luận vào bài viết này',
    icon: 'chatbubble-ellipses-outline',
  },
  {
    key: 'allowShares',
    label: 'Cho phép chia sẻ',
    description: 'Người khác có thể chia sẻ lại bài viết',
    icon: 'repeat-outline',
  },
  {
    key: 'allowReactions',
    label: 'Cho phép bày tỏ cảm xúc',
    description: 'Người khác có thể thả cảm xúc',
    icon: 'happy-outline',
  },
];

const HASHTAG_REGEX = /(#[A-Za-z0-9_]+)/g;
const MAX_IMAGE_FILES = 10;
const MAX_VIDEO_DURATION_SECONDS = 15;
const DEFAULT_HASHTAG_SUGGESTIONS: HashtagSearchItem[] = [
  { id: 'fallback-1', tag: '#zalo', usageCount: 0 },
  { id: 'fallback-2', tag: '#congnghemoi', usageCount: 0 },
  { id: 'fallback-3', tag: '#news', usageCount: 0 },
  { id: 'fallback-4', tag: '#trend', usageCount: 0 },
  { id: 'fallback-5', tag: '#foryou', usageCount: 0 },
];

export default function EditPostScreen() {
  const inputRef = useRef<TextInput>(null);
  const router = useRouter();
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const currentUser = useAuthStore((state) => state.user);
  const updateFeedPost = useFeedStore((state) => state.updatePost);

  const [originalPost, setOriginalPost] = useState<Post | null>(null);
  const [isPostLoading, setIsPostLoading] = useState(true);
  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyOption>('PUBLIC');
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [medias, setMedias] = useState<LocalMedia[]>([]);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [activeTrigger, setActiveTrigger] = useState<'mention' | 'hashtag' | null>(null);
  const [triggerQuery, setTriggerQuery] = useState('');
  const [triggerStart, setTriggerStart] = useState<number | null>(null);
  const [mentionSuggestions, setMentionSuggestions] = useState<MentionUser[]>([]);
  const [hashtagSuggestions, setHashtagSuggestions] = useState<HashtagSearchItem[]>([]);
  const [exactHashtagSuggestion, setExactHashtagSuggestion] = useState<HashtagSearchItem | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [postPermissions, setPostPermissions] = useState({
    allowComments: true,
    allowShares: true,
    allowReactions: true,
  });

  const canSubmit = useMemo(() => content.trim().length > 0 || medias.length > 0, [content, medias.length]);

  const displayName = useMemo(() => {
    const fullName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    return fullName || currentUser?.username || 'Người dùng';
  }, [currentUser?.firstName, currentUser?.lastName, currentUser?.username]);

  const avatarUri = useMemo(() => {
    if (currentUser?.avatar?.trim()) return currentUser.avatar;
    const seed = currentUser?._id || currentUser?.username || displayName;
    return `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(seed)}&size=80`;
  }, [currentUser?.avatar, currentUser?._id, currentUser?.username, displayName]);

  const selectedPrivacy = PRIVACY_OPTIONS.find((item) => item.key === privacy);
  const activeSuggestions = activeTrigger === 'mention' ? mentionSuggestions : hashtagSuggestions;
  const visibleHashtagSuggestions = useMemo(() => {
    if (activeTrigger !== 'hashtag') return hashtagSuggestions;

    if (exactHashtagSuggestion) {
      const hasExactInList = hashtagSuggestions.some(
        (item) => (item.tag || '').toLowerCase() === (exactHashtagSuggestion.tag || '').toLowerCase()
      );

      if (hasExactInList) return hashtagSuggestions;
      return [exactHashtagSuggestion, ...hashtagSuggestions];
    }

    const q = triggerQuery.trim().toLowerCase();
    if (!q) return hashtagSuggestions;

    const typedTag = `#${q}`;
    const alreadyExists = hashtagSuggestions.some((item) => (item.tag || '').toLowerCase() === typedTag);
    if (alreadyExists) return hashtagSuggestions;

    return [{ id: `typed-${q}`, tag: typedTag, usageCount: 0 }, ...hashtagSuggestions];
  }, [activeTrigger, triggerQuery, hashtagSuggestions, exactHashtagSuggestion]);

  const highlightedContent = useMemo(() => {
    const value = content || '';
    const parts = value.split(HASHTAG_REGEX);

    return parts.map((part, index) => {
      const isTag = HASHTAG_REGEX.test(part);
      HASHTAG_REGEX.lastIndex = 0;

      return {
        id: `${index}-${part}`,
        text: part,
        isHashtag: isTag,
      };
    });
  }, [content]);

  const hydratePostForEditing = useCallback(async () => {
    if (!postId) {
      setErrorMessage('Không tìm thấy mã bài viết để chỉnh sửa.');
      setIsPostLoading(false);
      return;
    }

    try {
      setIsPostLoading(true);
      setErrorMessage(null);

      const postDetail = await postService.getOne(postId);
      if (!postDetail?._id) {
        throw new Error('Không tải được dữ liệu bài viết.');
      }

      const ownerId = postDetail.userId?._id;
      if (ownerId && currentUser?._id && ownerId !== currentUser._id) {
        appAlert('Không thể chỉnh sửa', 'Bạn chỉ có thể chỉnh sửa bài viết của mình.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
        return;
      }

      const initialContent = postDetail.content || '';
      const initialMedia: LocalMedia[] = Array.isArray(postDetail.media)
        ? postDetail.media.map((media, index) => ({
            id: media.publicId || `${postDetail._id}-media-${index}`,
            uri: media.url,
            mediaType: media.mediaType,
            publicId: media.publicId,
            isUploaded: true,
            width: media.width,
            height: media.height,
            duration: media.duration,
            mimeType: media.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg',
          }))
        : [];

      setOriginalPost(postDetail);
      setContent(initialContent);
      setPrivacy((postDetail.privacy || 'PUBLIC') as PrivacyOption);
      setMedias(initialMedia);
      setPostPermissions({
        allowComments: postDetail.allowComments ?? true,
        allowShares: postDetail.allowShares ?? true,
        allowReactions: postDetail.allowReactions ?? true,
      });
      setSelection({ start: initialContent.length, end: initialContent.length });
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Không thể tải bài viết để chỉnh sửa. Vui lòng thử lại.';
      setErrorMessage(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setIsPostLoading(false);
    }
  }, [postId, currentUser?._id, router]);

  useEffect(() => {
    void hydratePostForEditing();
  }, [hydratePostForEditing]);

  useEffect(() => {
    if (selection.start !== selection.end) {
      setActiveTrigger(null);
      return;
    }

    // Android đôi khi không cập nhật selection kịp khi đang gõ ở cuối dòng.
    const safeCursor = selection.start === 0 && content.length > 0 ? content.length : selection.start;
    const beforeCursor = content.slice(0, safeCursor);
    const triggerMatch = beforeCursor.match(/(?:^|\s)([@#])([A-Za-z0-9_]*)$/);

    if (!triggerMatch) {
      setActiveTrigger(null);
      return;
    }

    const symbol = triggerMatch[1];
    const query = triggerMatch[2] || '';
    const start = safeCursor - query.length - 1;

    setTriggerStart(start);
    setTriggerQuery(query);
    setActiveTrigger(symbol === '@' ? 'mention' : 'hashtag');
  }, [content, selection]);

  useEffect(() => {
    let mounted = true;

    const fetchSuggestions = async () => {
      if (!activeTrigger) return;

      setIsSuggesting(true);
      try {
        if (activeTrigger === 'mention') {
          setExactHashtagSuggestion(null);
          const users = await userService.searchUser(triggerQuery, 8);
          if (mounted) setMentionSuggestions(Array.isArray(users) ? users : []);
          return;
        }

        if (!triggerQuery.trim()) {
          setExactHashtagSuggestion(null);
          const trending = await hashtagService.getTrendingHashtags(8);
          if (mounted) {
            const normalized = Array.isArray(trending) ? trending : [];
            setHashtagSuggestions(normalized.length ? normalized : DEFAULT_HASHTAG_SUGGESTIONS);
          }
          return;
        }

        const [tags, exact] = await Promise.all([
          hashtagService.searchHashtags(triggerQuery, 8),
          hashtagService.getHashtag(triggerQuery),
        ]);

        if (mounted) {
          setExactHashtagSuggestion(exact || null);
          const normalized = Array.isArray(tags) ? tags : [];
          if (normalized.length) {
            setHashtagSuggestions(normalized);
          } else {
            const lower = triggerQuery.toLowerCase();
            setHashtagSuggestions(
              DEFAULT_HASHTAG_SUGGESTIONS.filter((item) => item.tag.toLowerCase().includes(lower))
            );
          }
        }
      } catch {
        if (mounted) {
          setMentionSuggestions([]);
          setExactHashtagSuggestion(null);
          if (activeTrigger === 'hashtag') {
            const lower = triggerQuery.toLowerCase();
            const fallback = !lower
              ? DEFAULT_HASHTAG_SUGGESTIONS
              : DEFAULT_HASHTAG_SUGGESTIONS.filter((item) => item.tag.toLowerCase().includes(lower));
            setHashtagSuggestions(fallback);
          } else {
            setHashtagSuggestions([]);
          }
        }
      } finally {
        if (mounted) setIsSuggesting(false);
      }
    };

    const timer = setTimeout(fetchSuggestions, 220);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [activeTrigger, triggerQuery]);

  const insertSuggestion = (value: string) => {
    if (!activeTrigger || triggerStart === null) return;

    const symbol = activeTrigger === 'mention' ? '@' : '#';
    const token = `${symbol}${value}`;
    const before = content.slice(0, triggerStart);
    const after = content.slice(selection.start);
    const normalizedAfter = after.startsWith(' ') ? after.slice(1) : after;
    const nextText = `${before}${token} ${normalizedAfter}`;
    const nextCursor = (before + token + ' ').length;

    setContent(nextText);
    setSelection({ start: nextCursor, end: nextCursor });
    setActiveTrigger(null);
    setMentionSuggestions([]);
    setHashtagSuggestions([]);

    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onSelectionChange = (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
    setSelection(event.nativeEvent.selection);
  };

  const appendSelectedAssets = (assets: any[]) => {
    let skippedLongVideos = 0;
    let skippedImagesOverLimit = 0;

    setMedias((prev) => {
      const next = [...prev];
      let imageCount = next.filter((item) => item.mediaType === 'IMAGE').length;

      for (const asset of assets) {
        const isVideo = asset?.type === 'video';
        const durationMs = typeof asset?.duration === 'number' ? asset.duration : 0;

        if (isVideo && durationMs > MAX_VIDEO_DURATION_SECONDS * 1000) {
          skippedLongVideos += 1;
          continue;
        }

        if (!isVideo && imageCount >= MAX_IMAGE_FILES) {
          skippedImagesOverLimit += 1;
          continue;
        }

        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          uri: asset.uri,
          mediaType: isVideo ? 'VIDEO' : 'IMAGE',
          isUploaded: false,
          width: asset.width,
          height: asset.height,
          duration: typeof asset?.duration === 'number' ? Math.round(asset.duration / 1000) : undefined,
          mimeType: asset.mimeType,
          fileName: asset.fileName,
        });

        if (!isVideo) imageCount += 1;
      }

      return next;
    });

    if (skippedLongVideos > 0) {
      appAlert('Giới hạn video', `Đã bỏ qua ${skippedLongVideos} video dài hơn ${MAX_VIDEO_DURATION_SECONDS}s.`);
    }

    if (skippedImagesOverLimit > 0) {
      appAlert('Giới hạn ảnh', `Tối đa ${MAX_IMAGE_FILES} ảnh. Đã bỏ qua ${skippedImagesOverLimit} ảnh.`);
    }
  };

  const openGallery = async () => {
    try {
      const ImagePicker = require('expo-image-picker');
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền thư viện để chọn ảnh/video.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.9,
        selectionLimit: 20,
        videoMaxDuration: MAX_VIDEO_DURATION_SECONDS,
      });

      if (result.canceled) return;

      appendSelectedAssets(result.assets || []);
    } catch {
      appAlert('Thông báo', 'Thiết bị chưa hỗ trợ mở thư viện trong môi trường hiện tại.');
    }
  };

  const openCamera = async () => {
    try {
      const ImagePicker = require('expo-image-picker');
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        appAlert('Quyền truy cập', 'Bạn cần cấp quyền camera để chụp ảnh/quay video.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.9,
        videoMaxDuration: MAX_VIDEO_DURATION_SECONDS,
      });

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset) return;

      appendSelectedAssets([asset]);
    } catch {
      appAlert('Thông báo', 'Thiết bị chưa hỗ trợ mở camera trong môi trường hiện tại.');
    }
  };

  const compressImageIfNeeded = async (media: LocalMedia) => {
    if (media.mediaType !== 'IMAGE') {
      return {
        uri: media.uri,
        width: media.width,
        height: media.height,
      };
    }

    const targetWidth = media.width && media.width > 1920 ? 1920 : media.width;
    const actions = targetWidth ? [{ resize: { width: targetWidth } }] : [];

    const manipulated = await ImageManipulator.manipulateAsync(media.uri, actions, {
      compress: 0.82,
      format: ImageManipulator.SaveFormat.JPEG,
    });

    return {
      uri: manipulated.uri,
      width: manipulated.width,
      height: manipulated.height,
    };
  };

  const buildUploadFileName = (media: LocalMedia, index: number) => {
    if (media.fileName?.trim()) return media.fileName;

    const extFromMime = media.mimeType?.split('/')[1];
    const fallbackExt = media.mediaType === 'VIDEO' ? 'mp4' : 'jpg';
    const ext = extFromMime || fallbackExt;
    return `post-media-${Date.now()}-${index}.${ext}`;
  };

  const buildUploadMimeType = (media: LocalMedia) => {
    if (media.mimeType?.trim()) return media.mimeType;
    return media.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg';
  };

  const uploadAndBuildMediaDtos = async (): Promise<MediaItem[]> => {
    if (!medias.length) return [];

    const mediasToUpload = medias.filter((media) => !media.isUploaded);

    const prepared = await Promise.all(
      mediasToUpload.map(async (media, index) => {
        const compressed = await compressImageIfNeeded(media);
        return {
          file: {
            uri: compressed.uri,
            name: buildUploadFileName(media, index),
            type: buildUploadMimeType(media),
          },
          localMeta: {
            mediaType: media.mediaType,
            width: compressed.width,
            height: compressed.height,
            duration: media.duration,
          },
        };
      })
    );

    const uploadResults = prepared.length
      ? await uploadService.uploadMultipleFiles(
          prepared.map((item) => item.file),
          'post'
        )
      : [];

    let uploadCursor = 0;

    const result = medias
      .map((media) => {
        if (media.isUploaded && media.publicId) {
          return {
            mediaType: media.mediaType,
            url: media.uri,
            publicId: media.publicId,
            ...(typeof media.width === 'number' ? { width: media.width } : {}),
            ...(typeof media.height === 'number' ? { height: media.height } : {}),
            ...(typeof media.duration === 'number' ? { duration: media.duration } : {}),
          } as MediaItem;
        }

        const upload = uploadResults[uploadCursor];
        const localMeta = prepared[uploadCursor]?.localMeta;
        uploadCursor += 1;

        if (!upload) return null;

        return {
          mediaType: (upload.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE') as 'IMAGE' | 'VIDEO',
          url: upload.url,
          publicId: upload.publicId,
          ...(typeof localMeta?.width === 'number' ? { width: localMeta.width } : {}),
          ...(typeof localMeta?.height === 'number' ? { height: localMeta.height } : {}),
          ...(typeof localMeta?.duration === 'number' ? { duration: localMeta.duration } : {}),
        } as MediaItem;
      })
      .filter((item): item is MediaItem => item !== null);

    return result;
  };

  const removeMedia = (id: string) => {
    setMedias((prev) => prev.filter((item) => item.id !== id));
  };

  const togglePermission = (key: PostPermissionKey) => {
    setPostPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const submitPost = async () => {
    if (!postId) {
      appAlert('Lỗi', 'Không tìm thấy mã bài viết để cập nhật.');
      return;
    }

    if (!canSubmit || isUploading) {
      if (!isUploading) {
        appAlert('Thông báo', 'Hãy nhập nội dung hoặc thêm ảnh');
      }
      return;
    }

    setErrorMessage(null);

    try {
      setIsUploading(true);

      const mediaDtos = await uploadAndBuildMediaDtos();
      const updatePostDto = {
        content: content.trim(),
        media: mediaDtos,
        privacy,
        allowComments: postPermissions.allowComments,
        allowShares: postPermissions.allowShares,
        allowReactions: postPermissions.allowReactions,
      };

      const updatedPost = await postService.update(postId, updatePostDto);
      if (!updatedPost?._id) {
        throw new Error('Không nhận được dữ liệu bài viết sau khi cập nhật.');
      }

      const normalizedUpdatedPost: Post = {
        ...(originalPost || ({} as Post)),
        ...(updatedPost as Partial<Post>),
        _id: originalPost?._id || updatedPost._id || postId,
        userId: ((updatedPost as Partial<Post>)?.userId ||
          originalPost?.userId || {
            _id: currentUser?._id || '',
            firstName: currentUser?.firstName || '',
            lastName: currentUser?.lastName || '',
            avatar: currentUser?.avatar,
            username: currentUser?.username,
          }) as Post['userId'],
        content: (updatedPost as Partial<Post>)?.content ?? updatePostDto.content,
        media:
          (updatedPost as Partial<Post>)?.media && Array.isArray((updatedPost as Partial<Post>).media)
            ? ((updatedPost as Partial<Post>).media as MediaItem[])
            : updatePostDto.media,
        privacy: ((updatedPost as Partial<Post>)?.privacy ?? updatePostDto.privacy) as PrivacyOption,
        allowComments: (updatedPost as Partial<Post>)?.allowComments ?? updatePostDto.allowComments,
        allowShares: (updatedPost as Partial<Post>)?.allowShares ?? updatePostDto.allowShares,
        allowReactions: (updatedPost as Partial<Post>)?.allowReactions ?? updatePostDto.allowReactions,
        totalReacts: (updatedPost as Partial<Post>)?.totalReacts ?? originalPost?.totalReacts ?? 0,
        totalComments: (updatedPost as Partial<Post>)?.totalComments ?? originalPost?.totalComments ?? 0,
        totalShares: (updatedPost as Partial<Post>)?.totalShares ?? originalPost?.totalShares ?? 0,
        createdAt: (updatedPost as Partial<Post>)?.createdAt ?? originalPost?.createdAt ?? new Date().toISOString(),
        updatedAt: (updatedPost as Partial<Post>)?.updatedAt ?? new Date().toISOString(),
        reactInfo: (updatedPost as Partial<Post>)?.reactInfo ?? originalPost?.reactInfo ?? { isReact: false, type: null },
        topReactions: (updatedPost as Partial<Post>)?.topReactions ?? originalPost?.topReactions ?? [],
        isEdited: true,
      };

      updateFeedPost(postId, normalizedUpdatedPost);
      setOriginalPost(normalizedUpdatedPost);

      setErrorMessage(null);

      appAlert('Thành công', 'Cập nhật bài viết thành công!', [
        {
          text: 'OK',
          onPress: () =>
            router.replace({
              pathname: '/(tabs)/feed/[postId]',
              params: { postId },
            } as any),
        },
      ]);
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Có lỗi mạng khi cập nhật bài viết. Vui lòng thử lại.';
      setErrorMessage(message);
    } finally {
      setIsUploading(false);
    }
  };

  const onPressPost = () => {
    void submitPost();
  };

  if (isPostLoading && !originalPost) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0084ff" />
        </View>
      </SafeAreaView>
    );
  }

  if (!isPostLoading && !originalPost) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={['top']}>
        <View style={[styles.header, { borderBottomColor: isDark ? '#252525' : '#e8e8e8' }]}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="close" size={24} color={isDark ? '#fff' : '#111'} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111' }]}>Chỉnh sửa bài viết</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={[styles.errorWrap, { backgroundColor: isDark ? '#32191a' : '#ffecec', borderColor: isDark ? '#6a2e31' : '#ffcccc' }]}>
          <Text style={[styles.errorText, { color: isDark ? '#ffb8b8' : '#c9212b' }]}>
            {errorMessage || 'Không tải được bài viết để chỉnh sửa.'}
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => void hydratePostForEditing()}>
            <Text style={styles.retryButtonText}>Tải lại</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const renderMediaItem = ({ item }: { item: LocalMedia }) => (
    <View style={styles.mediaItemWrap}>
      <Image source={{ uri: item.uri }} style={styles.mediaThumb} />
      {item.mediaType === 'VIDEO' && (
        <View style={styles.videoBadge}>
          <Ionicons name="videocam" size={12} color="#fff" />
        </View>
      )}
      <TouchableOpacity style={styles.removeMediaBtn} onPress={() => removeMedia(item.id)}>
        <Ionicons name="close" size={14} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#252525' : '#e8e8e8' }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="close" size={24} color={isDark ? '#fff' : '#111'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111' }]}>Chỉnh sửa bài viết</Text>
        <TouchableOpacity
          disabled={!canSubmit || isUploading}
          onPress={onPressPost}
          style={[styles.postBtn, { opacity: canSubmit && !isUploading ? 1 : 0.45 }]}
        >
          <View style={styles.postBtnContent}>
            {isUploading && <ActivityIndicator size="small" color="#0084ff" style={{ marginRight: 6 }} />}
            <Text style={styles.postBtnText}>{isUploading ? 'Đang lưu...' : 'Lưu'}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={[styles.profileRow, { borderBottomColor: isDark ? '#232323' : '#efefef' }]}>
        <Image source={{ uri: avatarUri }} style={styles.avatar} />
        <View style={styles.profileInfo}>
          <Text style={[styles.profileName, { color: isDark ? '#fff' : '#111' }]}>{displayName}</Text>
          <TouchableOpacity
            style={[styles.privacyChip, { backgroundColor: isDark ? '#1f1f1f' : '#f3f4f7' }]}
            onPress={() => setShowPrivacyModal(true)}
          >
            {selectedPrivacy && (
              <>
                <Ionicons name={selectedPrivacy.icon} size={14} color={isDark ? '#bbb' : '#666'} />
                <Text style={[styles.privacyText, { color: isDark ? '#bbb' : '#666' }]}>{selectedPrivacy.label}</Text>
              </>
            )}
            <Ionicons name="chevron-down" size={14} color={isDark ? '#999' : '#888'} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.contentInputWrap}>
        {!content.length && (
          <Text
            pointerEvents="none"
            style={[styles.inputPlaceholder, { color: isDark ? '#777' : '#9a9a9a' }]}
          >
            Bạn đang nghĩ gì?
          </Text>
        )}

        <Text pointerEvents="none" style={[styles.highlightText, { color: isDark ? '#fff' : '#111' }]}> 
          {highlightedContent.map((chunk) => (
            <Text
              key={chunk.id}
              style={chunk.isHashtag ? styles.hashtagText : undefined}
            >
              {chunk.text}
            </Text>
          ))}
        </Text>

        <TextInput
          ref={inputRef}
          multiline
          value={content}
          onChangeText={setContent}
          selection={selection}
          onSelectionChange={onSelectionChange}
          selectionColor={isDark ? '#fff' : '#111'}
          style={[
            styles.contentInput,
            styles.contentInputOverlay,
            {
              color: 'transparent',
            },
          ]}
        />

        {activeTrigger && (
          <View
            style={[
              styles.suggestionWrap,
              {
                backgroundColor: isDark ? '#161616' : '#fff',
                borderColor: isDark ? '#2c2c2c' : '#e9e9e9',
              },
            ]}
          >
            {isSuggesting ? (
              <Text style={[styles.suggestionHint, { color: isDark ? '#999' : '#666' }]}>Đang gợi ý...</Text>
            ) : (activeTrigger === 'hashtag' ? visibleHashtagSuggestions : activeSuggestions).length === 0 ? (
              <Text style={[styles.suggestionHint, { color: isDark ? '#999' : '#666' }]}>Không có gợi ý phù hợp</Text>
            ) : (
              (activeTrigger === 'hashtag' ? visibleHashtagSuggestions : activeSuggestions).map((item: any, index: number) => {
                if (activeTrigger === 'mention') {
                  const mention = item as MentionUser;
                  const fullName = `${mention.firstName || ''} ${mention.lastName || ''}`.trim() || mention.username;
                  const avatar = mention.avatar || `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(mention.username)}&size=64`;

                  return (
                    <TouchableOpacity
                      key={`${mention._id || mention.username || 'mention'}-${index}`}
                      style={styles.suggestionItem}
                      onPress={() => insertSuggestion(mention.username)}
                    >
                      <Image source={{ uri: avatar }} style={styles.suggestionAvatar} />
                      <View style={styles.suggestionContent}>
                        <Text style={[styles.suggestionMain, { color: isDark ? '#fff' : '#111' }]}>{fullName}</Text>
                        <Text style={[styles.suggestionSub, { color: isDark ? '#aaa' : '#666' }]}>@{mention.username}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                }

                const hashtag = item as HashtagSearchItem;
                const plainTag = (hashtag.tag || '').replace(/^#/, '');
                const isLocalSuggestion =
                  (hashtag.id || '').startsWith('typed-') ||
                  (hashtag.id || '').startsWith('fallback-');
                return (
                  <TouchableOpacity
                    key={`${hashtag.id || hashtag.tag || 'hashtag'}-${index}`}
                    style={styles.suggestionItem}
                    onPress={() => insertSuggestion(plainTag)}
                  >
                    <View style={[styles.suggestionTagIcon, { backgroundColor: isDark ? '#243146' : '#e9f2ff' }]}>
                      <Text style={styles.suggestionTagIconText}>#</Text>
                    </View>
                    <View style={styles.suggestionContent}>
                      <Text style={[styles.suggestionMain, { color: isDark ? '#fff' : '#111' }]}>{hashtag.tag}</Text>
                      <Text style={[styles.suggestionSub, { color: isDark ? '#aaa' : '#666' }]}>
                        {isLocalSuggestion
                          ? 'Hashtag mới hoặc chưa đồng bộ thống kê'
                          : `${hashtag.usageCount || 0} lượt sử dụng`}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}
      </View>

      {!!medias.length && (
        <View style={styles.mediaSection}>
          <FlatList
            data={medias}
            keyExtractor={(item) => item.id}
            numColumns={3}
            renderItem={renderMediaItem}
            scrollEnabled={false}
            columnWrapperStyle={styles.mediaRow}
            contentContainerStyle={{ gap: 8 }}
          />

          <View style={[styles.previewWrap, { backgroundColor: isDark ? '#141414' : '#f7f8fb', borderColor: isDark ? '#2a2a2a' : '#ececf2' }]}>
            <Text style={[styles.previewTitle, { color: isDark ? '#ddd' : '#444' }]}>Preview</Text>
            <Text style={[styles.previewText, { color: isDark ? '#aaa' : '#666' }]} numberOfLines={2}>
              {content.trim() || 'Chưa có nội dung văn bản'}
            </Text>
            <Text style={[styles.previewMeta, { color: isDark ? '#888' : '#888' }]}>Media đã chọn: {medias.length}</Text>
          </View>
        </View>
      )}

      <View
        style={[
          styles.settingsCard,
          {
            backgroundColor: isDark ? '#121212' : '#f8f9fc',
            borderColor: isDark ? '#242424' : '#e7ebf2',
          },
        ]}
      >
        <Text style={[styles.settingsTitle, { color: isDark ? '#fff' : '#111' }]}>Cài đặt bài viết</Text>
        {POST_PERMISSION_OPTIONS.map((option) => {
          const enabled = postPermissions[option.key];
          return (
            <TouchableOpacity
              key={option.key}
              style={styles.settingRow}
              onPress={() => togglePermission(option.key)}
              activeOpacity={0.8}
            >
              <View style={styles.settingLeft}>
                <Ionicons name={option.icon} size={18} color={enabled ? '#0084ff' : isDark ? '#8a8a8a' : '#777'} />
                <View style={styles.settingTextWrap}>
                  <Text style={[styles.settingLabel, { color: isDark ? '#f5f5f5' : '#1a1a1a' }]}>{option.label}</Text>
                  <Text style={[styles.settingDescription, { color: isDark ? '#9b9b9b' : '#6d7483' }]}>
                    {option.description}
                  </Text>
                </View>
              </View>
              <Ionicons
                name={enabled ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={enabled ? '#0084ff' : isDark ? '#666' : '#a2a8b3'}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {!!errorMessage && (
        <View style={[styles.errorWrap, { backgroundColor: isDark ? '#32191a' : '#ffecec', borderColor: isDark ? '#6a2e31' : '#ffcccc' }]}>
          <Text style={[styles.errorText, { color: isDark ? '#ffb8b8' : '#c9212b' }]}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              if (!originalPost?._id) {
                void hydratePostForEditing();
                return;
              }
              void submitPost();
            }}
            disabled={isUploading}
          >
            <Text style={styles.retryButtonText}>{isUploading ? 'Đang thử lại...' : originalPost?._id ? 'Thử lại' : 'Tải lại'}</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.toolbar, { borderTopColor: isDark ? '#252525' : '#ececec', backgroundColor: isDark ? '#0f0f0f' : '#fff' }]}>
        <TouchableOpacity style={styles.toolBtn} onPress={openCamera}>
          <Ionicons name="camera-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={openGallery}>
          <Ionicons name="images-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Thư viện</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={() => appAlert('Emoji', 'Sẽ bổ sung emoji picker ở bước tiếp theo.') }>
          <Ionicons name="happy-outline" size={20} color="#0084ff" />
          <Text style={[styles.toolText, { color: isDark ? '#ddd' : '#333' }]}>Emoji</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showPrivacyModal} transparent animationType="fade" onRequestClose={() => setShowPrivacyModal(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalDismiss} activeOpacity={1} onPress={() => setShowPrivacyModal(false)} />
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#171717' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: isDark ? '#fff' : '#111' }]}>Chọn quyền riêng tư</Text>
            {PRIVACY_OPTIONS.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.privacyOption}
                onPress={() => {
                  setPrivacy(item.key);
                  setShowPrivacyModal(false);
                }}
              >
                <Ionicons name={item.icon} size={18} color={privacy === item.key ? '#0084ff' : isDark ? '#aaa' : '#666'} />
                <Text style={[styles.privacyOptionText, { color: privacy === item.key ? '#0084ff' : isDark ? '#ddd' : '#333' }]}>{item.label}</Text>
                {privacy === item.key && <Ionicons name="checkmark" size={18} color="#0084ff" />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    height: 52,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  postBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  postBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  postBtnText: {
    color: '#0084ff',
    fontWeight: '700',
    fontSize: 15,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 5,
  },
  privacyChip: {
    alignSelf: 'flex-start',
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  privacyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  contentInput: {
    minHeight: 160,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: 'top',
    lineHeight: 24,
  },
  contentInputOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
  contentInputWrap: {
    minHeight: 160,
    position: 'relative',
  },
  inputPlaceholder: {
    position: 'absolute',
    left: 14,
    top: 14,
    fontSize: 16,
    zIndex: 1,
  },
  highlightText: {
    minHeight: 160,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    lineHeight: 24,
    zIndex: 1,
  },
  hashtagText: {
    color: '#0A84FF',
    fontWeight: '700',
  },
  suggestionWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: 122,
    borderRadius: 12,
    borderWidth: 1,
    zIndex: 20,
    maxHeight: 260,
    overflow: 'hidden',
  },
  suggestionHint: {
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d9d9d9',
  },
  suggestionAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
  },
  suggestionContent: {
    flex: 1,
  },
  suggestionMain: {
    fontSize: 14,
    fontWeight: '600',
  },
  suggestionSub: {
    fontSize: 12,
    marginTop: 2,
  },
  suggestionTagIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  suggestionTagIconText: {
    color: '#0A84FF',
    fontSize: 16,
    fontWeight: '700',
  },
  mediaSection: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 12,
  },
  mediaRow: {
    gap: 8,
  },
  mediaItemWrap: {
    width: '31.5%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#ddd',
    position: 'relative',
  },
  mediaThumb: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewWrap: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  previewTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  previewText: {
    fontSize: 13,
    lineHeight: 18,
  },
  previewMeta: {
    marginTop: 6,
    fontSize: 11,
  },
  settingsCard: {
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  settingTextWrap: {
    marginLeft: 10,
    flex: 1,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  settingDescription: {
    marginTop: 2,
    fontSize: 12,
  },
  toolbar: {
    marginTop: 'auto',
    borderTopWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  errorWrap: {
    marginHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0084ff',
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  toolBtn: {
    alignItems: 'center',
    gap: 4,
  },
  toolText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalDismiss: {
    ...StyleSheet.absoluteFillObject,
  },
  modalCard: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  privacyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  privacyOptionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});

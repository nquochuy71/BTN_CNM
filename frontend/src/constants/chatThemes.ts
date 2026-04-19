// Chat themes for conversation customization
export interface ChatTheme {
  id: string;
  name: string;
  icon: string; // emoji or small image
  background: string; // CSS gradient, color, or image url()
  previewImage?: string; // Optional preview image path
}

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: "default",
    name: "Mặc định",
    icon: "💬",
    background: "#e5e7eb",
  },
  {
    id: "love",
    name: "Tôi yêu bạn",
    icon: "❤️",
    background: "linear-gradient(180deg, #fff5f5 0%, #ffe6e6 100%)",
  },
  {
    id: "chao2026",
    name: "Chào 2026!",
    icon: "🎉",
    background: "linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)",
  },
  {
    id: "cool_crew",
    name: "The Cool Crew",
    icon: "😎",
    background: "linear-gradient(180deg, #e0f7fa 0%, #b2ebf2 100%)",
  },
  {
    id: "relax",
    name: "Thư giãn",
    icon: "🌿",
    background: "linear-gradient(180deg, #e8f5e9 0%, #c8e6c9 100%)",
  },
  {
    id: "shape_friends",
    name: "Shape Friends",
    icon: "🔷",
    background: "linear-gradient(180deg, #e3f2fd 0%, #bbdefb 100%)",
  },
  {
    id: "avatar_fire",
    name: "Avatar: Lửa Và Tro Tàn",
    icon: "🔥",
    background: "linear-gradient(180deg, #fff3e0 0%, #ffe0b2 100%)",
  },
  {
    id: "wicked",
    name: "Wicked: For Good",
    icon: "🧙",
    background: "linear-gradient(180deg, #f3e5f5 0%, #e1bee7 100%)",
  },
  {
    id: "ocean",
    name: "Đại dương",
    icon: "🌊",
    background: "linear-gradient(180deg, #e0f2f1 0%, #b2dfdb 100%)",
  },
  {
    id: "sunset",
    name: "Hoàng hôn",
    icon: "🌅",
    background: "linear-gradient(180deg, #fce4ec 0%, #f8bbd9 100%)",
  },
  {
    id: "midnight",
    name: "Nửa đêm",
    icon: "🌙",
    background: "linear-gradient(180deg, #e8eaf6 0%, #c5cae9 100%)",
  },
  {
    id: "forest",
    name: "Rừng xanh",
    icon: "🌲",
    background: "linear-gradient(180deg, #f1f8e9 0%, #dcedc8 100%)",
  },
];

// Helper function to get theme by id (supports both hardcoded + DB themes)
export const getThemeById = (
  themeId: string | undefined,
  dbThemes: ChatTheme[] = [],
): ChatTheme => {
  if (!themeId) return CHAT_THEMES[0];
  // Search hardcoded themes first, then DB themes
  return (
    CHAT_THEMES.find((t) => t.id === themeId) ||
    dbThemes.find((t) => t.id === themeId) ||
    CHAT_THEMES[0]
  );
};

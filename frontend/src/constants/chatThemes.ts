// Chat themes for conversation customization
export interface ChatTheme {
    id: string;
    name: string;
    icon: string; // emoji or small image
    background: string; // CSS gradient or color
    messageBgOwn: string; // Own message bubble color
    messageBgOther: string; // Other's message bubble color
    previewImage?: string; // Optional preview image path
}

export const CHAT_THEMES: ChatTheme[] = [
    {
        id: "default",
        name: "Mặc định",
        icon: "💬",
        background: "#ffffff",
        messageBgOwn: "#1877f2",
        messageBgOther: "#f0f2f5",
    },
    {
        id: "love",
        name: "Tôi yêu bạn",
        icon: "❤️",
        background: "linear-gradient(180deg, #fff5f5 0%, #ffe6e6 100%)",
        messageBgOwn: "#ff6b6b",
        messageBgOther: "#fff0f0",
    },
    {
        id: "chao2026",
        name: "Chào 2026!",
        icon: "🎉",
        background: "linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)",
        messageBgOwn: "#f59e0b",
        messageBgOther: "#fef9e7",
    },
    {
        id: "cool_crew",
        name: "The Cool Crew",
        icon: "😎",
        background: "linear-gradient(180deg, #e0f7fa 0%, #b2ebf2 100%)",
        messageBgOwn: "#00acc1",
        messageBgOther: "#e0f7fa",
    },
    {
        id: "relax",
        name: "Thư giãn",
        icon: "🌿",
        background: "linear-gradient(180deg, #e8f5e9 0%, #c8e6c9 100%)",
        messageBgOwn: "#4caf50",
        messageBgOther: "#e8f5e9",
    },
    {
        id: "shape_friends",
        name: "Shape Friends",
        icon: "🔷",
        background: "linear-gradient(180deg, #e3f2fd 0%, #bbdefb 100%)",
        messageBgOwn: "#2196f3",
        messageBgOther: "#e3f2fd",
    },
    {
        id: "avatar_fire",
        name: "Avatar: Lửa Và Tro Tàn",
        icon: "🔥",
        background: "linear-gradient(180deg, #fff3e0 0%, #ffe0b2 100%)",
        messageBgOwn: "#ff5722",
        messageBgOther: "#fff3e0",
    },
    {
        id: "wicked",
        name: "Wicked: For Good",
        icon: "🧙",
        background: "linear-gradient(180deg, #f3e5f5 0%, #e1bee7 100%)",
        messageBgOwn: "#9c27b0",
        messageBgOther: "#f3e5f5",
    },
    {
        id: "ocean",
        name: "Đại dương",
        icon: "🌊",
        background: "linear-gradient(180deg, #e0f2f1 0%, #b2dfdb 100%)",
        messageBgOwn: "#009688",
        messageBgOther: "#e0f2f1",
    },
    {
        id: "sunset",
        name: "Hoàng hôn",
        icon: "🌅",
        background: "linear-gradient(180deg, #fce4ec 0%, #f8bbd9 100%)",
        messageBgOwn: "#e91e63",
        messageBgOther: "#fce4ec",
    },
    {
        id: "midnight",
        name: "Nửa đêm",
        icon: "🌙",
        background: "linear-gradient(180deg, #e8eaf6 0%, #c5cae9 100%)",
        messageBgOwn: "#3f51b5",
        messageBgOther: "#e8eaf6",
    },
    {
        id: "forest",
        name: "Rừng xanh",
        icon: "🌲",
        background: "linear-gradient(180deg, #f1f8e9 0%, #dcedc8 100%)",
        messageBgOwn: "#689f38",
        messageBgOther: "#f1f8e9",
    },
];

// Helper function to get theme by id
export const getThemeById = (themeId: string | undefined): ChatTheme => {
    return CHAT_THEMES.find((t) => t.id === themeId) || CHAT_THEMES[0];
};

// Notification sound utility
// Using a data URL for a simple beep sound to avoid CORS issues
const BEEP_SOUND = "/noti.mp3";

let notificationAudio: HTMLAudioElement | null = null;

export const playNotificationSound = () => {
    try {
        console.log("🔊 Attempting to play sound...");

        // Create audio element if not exists
        if (!notificationAudio) {
            notificationAudio = new Audio(BEEP_SOUND);
            notificationAudio.volume = 0.7;
        }

        // Reset and play
        notificationAudio.currentTime = 0;
        const playPromise = notificationAudio.play();

        if (playPromise !== undefined) {
            playPromise
                .then(() => {
                    console.log("✅ Sound played successfully");
                })
                .catch((err) => {
                    console.warn(
                        "⚠️ Could not play notification sound:",
                        err.message
                    );
                });
        }
    } catch (error) {
        console.warn("❌ Error playing notification sound:", error);
    }
};

export const preloadNotificationSound = () => {
    if (!notificationAudio) {
        notificationAudio = new Audio(BEEP_SOUND);
        notificationAudio.volume = 0.7;
        notificationAudio.load();
    }
};

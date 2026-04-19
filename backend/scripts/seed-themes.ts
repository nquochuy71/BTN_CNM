import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ThemeService } from '../src/theme/theme.service';

const CHAT_THEMES = [
  {
    name: "Mặc định",
    icon: "💬",
    background: "#e5e7eb",
    messageBgOwn: "#dbf0ff",
    messageBgOther: "#ffffff",
  },
  {
    name: "Tôi yêu bạn",
    icon: "❤️",
    background: "linear-gradient(180deg, #fff5f5 0%, #ffe6e6 100%)",
    messageBgOwn: "#ff6b6b",
    messageBgOther: "#fff0f0",
  },
  {
    name: "Chào 2026!",
    icon: "🎉",
    background: "linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)",
    messageBgOwn: "#f59e0b",
    messageBgOther: "#fef9e7",
  },
  {
    name: "The Cool Crew",
    icon: "😎",
    background: "linear-gradient(180deg, #e0f7fa 0%, #b2ebf2 100%)",
    messageBgOwn: "#00acc1",
    messageBgOther: "#e0f7fa",
  },
  {
    name: "Thư giãn",
    icon: "🌿",
    background: "linear-gradient(180deg, #e8f5e9 0%, #c8e6c9 100%)",
    messageBgOwn: "#4caf50",
    messageBgOther: "#e8f5e9",
  },
  {
    name: "Shape Friends",
    icon: "🔷",
    background: "linear-gradient(180deg, #e3f2fd 0%, #bbdefb 100%)",
    messageBgOwn: "#2196f3",
    messageBgOther: "#e3f2fd",
  },
  {
    name: "Avatar: Lửa Và Tro Tàn",
    icon: "🔥",
    background: "linear-gradient(180deg, #fff3e0 0%, #ffe0b2 100%)",
    messageBgOwn: "#ff5722",
    messageBgOther: "#fff3e0",
  },
  {
    name: "Wicked: For Good",
    icon: "🧙",
    background: "linear-gradient(180deg, #f3e5f5 0%, #e1bee7 100%)",
    messageBgOwn: "#9c27b0",
    messageBgOther: "#f3e5f5",
  },
  {
    name: "Đại dương",
    icon: "🌊",
    background: "linear-gradient(180deg, #e0f2f1 0%, #b2dfdb 100%)",
    messageBgOwn: "#009688",
    messageBgOther: "#e0f2f1",
  },
  {
    name: "Hoàng hôn",
    icon: "🌅",
    background: "linear-gradient(180deg, #fce4ec 0%, #f8bbd9 100%)",
    messageBgOwn: "#e91e63",
    messageBgOther: "#fce4ec",
  },
  {
    name: "Nửa đêm",
    icon: "🌙",
    background: "linear-gradient(180deg, #e8eaf6 0%, #c5cae9 100%)",
    messageBgOwn: "#3f51b5",
    messageBgOther: "#e8eaf6",
  },
  {
    name: "Rừng xanh",
    icon: "🌲",
    background: "linear-gradient(180deg, #f1f8e9 0%, #dcedc8 100%)",
    messageBgOwn: "#689f38",
    messageBgOther: "#f1f8e9",
  },
];

async function seedThemes() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const themeService = app.get(ThemeService);

  console.log('Seeding default themes...');
  for (const theme of CHAT_THEMES) {
    try {
      await themeService.create({
        ...theme,
        isGlobal: true,
      });
      console.log(`+ Seeded theme: ${theme.name}`);
    } catch (e) {
      console.log(`- Failed to seed theme ${theme.name}`);
    }
  }

  console.log('Done!');
  await app.close();
}

seedThemes();

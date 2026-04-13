import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Message } from '../chat/entities/message.entity';
import { Conversation } from '../conversation/entities/conversation.entity';
import { Account } from '../account/entities/account.entity';
import axios from 'axios';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly ollamaUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<Conversation>,
    @InjectModel(Account.name) private readonly accountModel: Model<Account>
  ) {
    this.ollamaUrl = this.configService.get<string>('OLLAMA_URL') || 'http://localhost:11434';
  }

  async generateResponse(
    prompt: string,
    options: { system?: string; context?: string } = {}
  ): Promise<string> {
    try {
      this.logger.log(`🤖 Requesting AI response for prompt: ${prompt.substring(0, 50)}...`);

      const systemMessage =
        options.system ||
        'You are a helpful assistant in a chat application called Social Chat (similar to Zalo). Reply concisely in Vietnamese.';
      const fullPrompt = options.context
        ? `Ngữ cảnh bổ sung:\n${options.context}\n\nCâu hỏi: ${prompt}`
        : prompt;

      this.logger.debug(
        `------- LLM PROMPT (Context Length: ${options.context?.length || 0}) -------`
      );
      this.logger.debug(fullPrompt);
      this.logger.debug(
        `-------------------------------------------------------------------------`
      );

      const response = await firstValueFrom(
        this.httpService.post(`${this.ollamaUrl}/api/generate`, {
          model: 'qwen2.5:1.5b',
          prompt: fullPrompt,
          stream: false,
          system: systemMessage,
        })
      );

      return response.data.response;
    } catch (error) {
      this.logger.error('Failed to call Ollama API', error);
      return 'Xin lỗi, tôi đang gặp trục trặc kỹ thuật và không thể trả lời lúc này.';
    }
  }

  async generateStreamResponse(
    prompt: string,
    options: { system?: string; context?: string } = {},
    onToken: (token: string, done: boolean) => void
  ): Promise<string> {
    const systemMessage =
      options.system ||
      'You are a helpful assistant in a chat application called Social Chat (similar to Zalo). Reply concisely in Vietnamese.';
    const fullPrompt = options.context
      ? `Ngữ cảnh bổ sung:\n${options.context}\n\nCâu hỏi: ${prompt}`
      : prompt;

    this.logger.log(`🤖 Streaming AI response for prompt: ${prompt.substring(0, 50)}...`);

    let fullResponse = '';
    try {
      const response = await axios.post(
        `${this.ollamaUrl}/api/generate`,
        {
          model: 'qwen2.5:1.5b',
          prompt: fullPrompt,
          stream: true,
          system: systemMessage,
        },
        { responseType: 'stream' }
      );

      return new Promise((resolve, reject) => {
        let buffer = '';
        response.data.on('data', (chunk: Buffer) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const json = JSON.parse(line);
              if (json.response) {
                fullResponse += json.response;
                onToken(json.response, false);
              }
              if (json.done) {
                onToken('', true);
              }
            } catch {
              /* skip malformed lines */
            }
          }
        });

        response.data.on('end', () => {
          if (buffer.trim()) {
            try {
              const json = JSON.parse(buffer);
              if (json.response) {
                fullResponse += json.response;
                onToken(json.response, false);
              }
            } catch {
              /* skip */
            }
          }
          onToken('', true);
          resolve(fullResponse);
        });

        response.data.on('error', (err: Error) => {
          this.logger.error('Stream error', err);
          reject(err);
        });
      });
    } catch (error) {
      this.logger.error('Failed to start Ollama stream', error);
      const fallback = 'Xin lỗi, tôi đang gặp trục trặc kỹ thuật và không thể trả lời lúc này.';
      onToken(fallback, true);
      return fallback;
    }
  }

  async getConversationHistory(conversationId: string): Promise<string> {
    const last24h = new Date();
    last24h.setHours(last24h.getHours() - 24);

    const messages = await this.messageModel
      .find({
        $or: [
          { conversationId: new Types.ObjectId(conversationId) },
          { conversationId: conversationId },
        ],
        createdAt: { $gte: last24h },
        isDeleted: { $ne: true },
        isRecalled: { $ne: true },
      })
      .sort({ createdAt: 1 })
      .limit(100)
      .populate('senderId', 'firstName lastName')
      .exec();

    this.logger.log(
      `Debugging getConversationHistory [conversationId: ${conversationId}]. Expected count: >0, Got: ${messages.length}`
    );
    const objectIdCheck = await this.messageModel.countDocuments({
      conversationId: new Types.ObjectId(conversationId),
    });
    const stringCheck = await this.messageModel.countDocuments({ conversationId: conversationId });
    this.logger.log(
      `Count objectId conversationId: ${objectIdCheck}, string conversationId: ${stringCheck}`
    );

    if (messages.length === 0) {
      return 'Không có tin nhắn nào trong 24h qua.';
    }

    return messages
      .filter((m: any) => {
        // Bỏ qua các lệnh điều khiển AI để tránh ô nhiễm context
        if (m.content && m.content.toLowerCase().startsWith('/ai')) return false;
        // Bỏ qua các thông báo từ chối của AI trước đó
        if (m.content && m.content.includes('không có thông tin cụ thể, việc tổng kết'))
          return false;
        return true;
      })
      .map((m: any) => {
        let name = 'Người dùng';
        if (m.senderId && typeof m.senderId === 'object') {
          name =
            `${m.senderId.firstName || ''} ${m.senderId.lastName || ''}`.trim() || 'Người dùng';
        } else if (typeof m.senderId === 'string') {
          name = 'Người dùng ' + m.senderId.toString().substring(0, 4);
        }
        const time = m.createdAt.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const contentStr = m.content || `[Gửi 1 ${m.type || 'file'}]`;
        return `[${time}] ${name}: ${contentStr}`;
      })
      .join('\n');
  }

  getAppKnowledgeBase(): string {
    return `
Dưới đây là thông tin về ứng dụng Social Chat:
1. Bảo mật đa yếu tố (MFA):
   - Hỗ trợ 3 phương thức: Email OTP, Google/Microsoft Authenticator (TOTP), và Khóa RSA (.pem).
   - Khóa RSA: Người dùng tải file private key (.pem) lên để xác thực khi đăng nhập. Đây là phương thức an toàn nhất.
2. Chat & Nhắn tin:
   - Chat cá nhân và chat nhóm.
   - Hỗ trợ gửi ảnh, video, file, icon, emoji và chia sẻ bài viết.
   - Tính năng thu hồi tin nhắn và trả lời tin nhắn (reply).
3. Mạng xã hội:
   - Đăng bài viết (Post), bình luận và thả cảm xúc.
   - Chia sẻ khoảnh khắc (Story) trong 24h.
4. Cuộc gọi: Hỗ trợ gọi Voice và Video Call real-time.
    `.trim();
  }

  async findAiBotAccount() {
    // Tìm hoặc tạo tài khoản AI Bot
    let bot = await this.accountModel.findOne({ role: 'BOT', username: 'ai_assistant' });
    if (!bot) {
      bot = await this.accountModel.create({
        firstName: 'Social Chat',
        lastName: 'AI',
        username: 'ai_assistant',
        password: 'prevent_login_' + Math.random(),
        role: 'BOT',
        avatar: 'https://cdn-icons-png.flaticon.com/512/4712/4712035.png', // Robot icon
        status: 'ACTIVE',
      });
    } else if (
      bot.firstName !== 'Social Chat' ||
      bot.lastName !== 'AI' ||
      bot.avatar !== 'https://cdn-icons-png.flaticon.com/512/4712/4712035.png'
    ) {
      // Đảm bảo thông tin luôn đồng bộ và rõ ràng
      bot.firstName = 'Social Chat';
      bot.lastName = 'AI';
      bot.avatar = 'https://cdn-icons-png.flaticon.com/512/4712/4712035.png';
      await bot.save();
    }
    return bot;
  }
}

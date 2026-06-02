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
  private readonly groqApiKey: string;
  private readonly groqModel: string;
  private readonly groqBaseUrl = 'https://api.groq.com/openai/v1';

  // Rate limit tracking (Groq free: 30 req/min, 14400 tokens/min)
  private requestTimestamps: number[] = [];
  private readonly MAX_REQUESTS_PER_MINUTE = 28; // giữ margin 2 req

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<Conversation>,
    @InjectModel(Account.name) private readonly accountModel: Model<Account>
  ) {
    this.groqApiKey = this.configService.get<string>('GROQ_API_KEY') || '';
    this.groqModel = this.configService.get<string>('GROQ_MODEL') || 'llama-3.1-8b-instant';

    if (!this.groqApiKey || this.groqApiKey === 'your_groq_api_key_here') {
      this.logger.warn('⚠️ GROQ_API_KEY chưa được cấu hình! AI sẽ không hoạt động.');
    } else {
      this.logger.log(`🤖 Groq AI đã sẵn sàng với model: ${this.groqModel}`);
    }
  }

  /**
   * Kiểm tra và chờ nếu đang vượt rate limit.
   * Trả về true nếu có thể gửi request, false nếu phải bỏ qua.
   */
  private async checkRateLimit(): Promise<boolean> {
    const now = Date.now();
    // Xóa timestamps cũ hơn 60 giây
    this.requestTimestamps = this.requestTimestamps.filter((t) => now - t < 60000);

    if (this.requestTimestamps.length >= this.MAX_REQUESTS_PER_MINUTE) {
      const oldestInWindow = this.requestTimestamps[0];
      const waitMs = 60000 - (now - oldestInWindow) + 500; // thêm 500ms buffer
      this.logger.warn(`⏳ Rate limit reached, waiting ${waitMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      // Xóa lại sau khi chờ
      this.requestTimestamps = this.requestTimestamps.filter((t) => Date.now() - t < 60000);
    }

    this.requestTimestamps.push(Date.now());
    return true;
  }

  /**
   * Ước tính số token từ text (xấp xỉ: 1 token ≈ 4 ký tự tiếng Việt)
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 3);
  }

  /**
   * Cắt context nếu vượt giới hạn token.
   * Groq llama-3.1-8b-instant có context window 128K nhưng rate limit 14400 tokens/min.
   * Giữ tổng prompt+context dưới ~5000 tokens để tiết kiệm.
   */
  private truncateContext(context: string, maxTokens: number = 4000): string {
    const estimated = this.estimateTokens(context);
    if (estimated <= maxTokens) return context;

    this.logger.warn(
      `📏 Context quá dài (~${estimated} tokens), cắt còn ~${maxTokens} tokens`
    );

    // Cắt từ đầu (giữ tin nhắn mới nhất)
    const lines = context.split('\n');
    let truncated = '';
    let currentTokens = 0;

    // Duyệt từ cuối lên (tin nhắn mới nhất trước)
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineTokens = this.estimateTokens(lines[i]);
      if (currentTokens + lineTokens > maxTokens) break;
      truncated = lines[i] + '\n' + truncated;
      currentTokens += lineTokens;
    }

    return `[...Một số tin nhắn cũ đã bị lược bỏ...]\n${truncated.trim()}`;
  }

  async generateResponse(
    prompt: string,
    options: { system?: string; context?: string } = {}
  ): Promise<string> {
    try {
      await this.checkRateLimit();

      this.logger.log(`🤖 Requesting AI response for prompt: ${prompt.substring(0, 50)}...`);

      const systemMessage =
        options.system ||
        'Bạn là Social Chat AI, trợ lý ảo thông minh, ấm áp và gần gũi trong ứng dụng nhắn tin Social Chat. Hãy phản hồi tự nhiên, gần gũi bằng tiếng Việt nhé.';

      // Xây dựng messages array theo chuẩn OpenAI
      const messages: { role: string; content: string }[] = [
        { role: 'system', content: systemMessage },
      ];

      // Nếu có context, thêm như một message riêng để model hiểu rõ hơn
      if (options.context) {
        const truncatedContext = this.truncateContext(options.context);
        messages.push({
          role: 'user',
          content: `Đây là ngữ cảnh/lịch sử cuộc hội thoại:\n\n${truncatedContext}`,
        });
        messages.push({
          role: 'assistant',
          content: 'Tôi đã đọc và hiểu ngữ cảnh. Hãy đặt câu hỏi hoặc yêu cầu.',
        });
      }

      messages.push({ role: 'user', content: prompt });

      this.logger.debug(
        `------- LLM MESSAGES (${messages.length} msgs, Context: ${options.context?.length || 0} chars) -------`
      );

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.groqBaseUrl}/chat/completions`,
          {
            model: this.groqModel,
            messages,
            temperature: 0.7,
            max_tokens: 1024,
            stream: false,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqApiKey}`,
              'Content-Type': 'application/json',
            },
          }
        )
      );

      const usage = response.data.usage;
      if (usage) {
        this.logger.log(
          `📊 Token usage: prompt=${usage.prompt_tokens}, completion=${usage.completion_tokens}, total=${usage.total_tokens}`
        );
      }

      return response.data.choices[0]?.message?.content || '';
    } catch (error: any) {
      const status = error?.response?.status;
      const errData = error?.response?.data;

      if (status === 429) {
        this.logger.error('🚫 Groq rate limit exceeded!', errData);
        return 'Xin lỗi, AI đang bận xử lý quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.';
      }

      this.logger.error('Failed to call Groq API', errData || error?.message);
      return 'Xin lỗi, tôi đang gặp trục trặc kỹ thuật và không thể trả lời lúc này.';
    }
  }

  async generateStreamResponse(
    prompt: string,
    options: { system?: string; context?: string } = {},
    onToken: (token: string, done: boolean) => void
  ): Promise<string> {
    await this.checkRateLimit();

    const systemMessage =
      options.system ||
      'Bạn là Social Chat AI, trợ lý ảo thông minh, ấm áp và gần gũi trong ứng dụng nhắn tin Social Chat. Hãy phản hồi tự nhiên, gần gũi bằng tiếng Việt nhé.';

    const messages: { role: string; content: string }[] = [
      { role: 'system', content: systemMessage },
    ];

    if (options.context) {
      const truncatedContext = this.truncateContext(options.context);
      messages.push({
        role: 'user',
        content: `Đây là ngữ cảnh/lịch sử cuộc hội thoại:\n\n${truncatedContext}`,
      });
      messages.push({
        role: 'assistant',
        content: 'Đã nắm được ngữ cảnh. Tôi sẵn sàng hỗ trợ.',
      });
    }

    messages.push({ role: 'user', content: prompt });

    this.logger.log(
      `🤖 Streaming AI response (${messages.length} msgs) for prompt: ${prompt.substring(0, 50)}...`
    );

    return this.streamGroqResponse(messages, onToken);
  }

  async generateStreamResponseWithTools(
    prompt: string,
    conversationId: string,
    systemPrompt: string,
    onToken: (token: string, done: boolean) => void
  ): Promise<string> {
    await this.checkRateLimit();

    // 1. Lấy context chat gần đây dưới dạng danh sách messages hội thoại
    const historyMessages = await this.getRecentChatMessages(conversationId, 8);

    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...historyMessages
    ];

    // Đảm bảo tin nhắn cuối cùng khớp với prompt và không bị lặp
    const cleanPrompt = prompt.startsWith('/ai ') ? prompt.substring(4).trim() : prompt;
    const lastMsg = messages[messages.length - 1];

    if (!lastMsg || lastMsg.role !== 'user' || lastMsg.content.trim() !== cleanPrompt.trim()) {
      messages.push({ role: 'user', content: cleanPrompt });
    }

    this.logger.debug(`💬 FINAL MESSAGES SENT TO GROQ: ${JSON.stringify(messages, null, 2)}`);

    const tools = [
      {
        type: 'function',
        function: {
          name: 'get_conversation_history',
          description: 'Lấy lịch sử cuộc trò chuyện (danh sách tin nhắn của người dùng trong 24 giờ qua). Bắt buộc sử dụng khi người dùng yêu cầu tóm tắt cuộc trò chuyện, hoặc khi họ hỏi về các nội dung đã được bàn bạc/thảo luận trước đó.',
          parameters: {
            type: 'object',
            properties: {},
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_app_knowledge_base',
          description: 'Lấy tài liệu hướng dẫn và thông tin chi tiết về các tính năng của ứng dụng Social Chat (như cách bật MFA, đăng nhập khóa RSA, thu hồi tin nhắn, chat nhóm, ghim tin nhắn, gọi video...). Bắt buộc sử dụng khi người dùng hỏi hướng dẫn sử dụng app hoặc hỏi app có hỗ trợ tính năng gì.',
          parameters: {
            type: 'object',
            properties: {},
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_conversation_info',
          description: 'Lấy thông tin phòng chat/cuộc trò chuyện hiện tại (loại trò chuyện, tên nhóm, số lượng thành viên và danh sách tên các thành viên). Bắt buộc sử dụng khi người dùng hỏi về phòng này có bao nhiêu người, tên các thành viên là gì, hoặc hỏi đây là phòng chat gì.',
          parameters: {
            type: 'object',
            properties: {},
          },
        },
      },
    ];

    this.logger.log(`🤖 Tool Calling: Sending initial request (stream: false) to determine tool usage...`);

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.groqBaseUrl}/chat/completions`,
          {
            model: this.groqModel,
            messages,
            tools,
            tool_choice: 'auto',
            temperature: 0.3, // Nhiệt độ thấp giúp AI chọn tool chính xác hơn
            max_tokens: 1024,
            stream: false,
          },
          {
            headers: {
              Authorization: `Bearer ${this.groqApiKey}`,
              'Content-Type': 'application/json',
            },
          }
        )
      );

      const choice = response.data.choices[0];
      const message = choice?.message;
      const toolCalls = message?.tool_calls;

      if (toolCalls && toolCalls.length > 0) {
        this.logger.log(`🔧 Groq requested ${toolCalls.length} tool calls.`);

        messages.push({
          role: 'assistant',
          content: message.content || '',
          tool_calls: toolCalls,
        });

        for (const toolCall of toolCalls) {
          const functionName = toolCall.function.name;
          this.logger.log(`🔧 Executing tool: ${functionName}`);

          let result = '';
          if (functionName === 'get_conversation_history') {
            result = await this.getConversationHistory(conversationId);
          } else if (functionName === 'get_app_knowledge_base') {
            result = this.getAppKnowledgeBase();
          } else if (functionName === 'get_conversation_info') {
            result = await this.getConversationInfo(conversationId);
          } else {
            result = `Không tìm thấy công cụ: ${functionName}`;
          }

          messages.push({
            role: 'tool',
            name: functionName,
            tool_call_id: toolCall.id,
            content: result,
          });
        }

        this.logger.log(`🤖 Tool Calling: Sending second request (stream: true) with tool results...`);
        return this.streamGroqResponse(messages, onToken);
      } else {
        const content = message?.content || '';
        this.logger.log(`🤖 Tool Calling: No tools requested. Simulating stream response...`);

        if (content) {
          const chunks = content.match(/.{1,4}/g) || [content];
          let i = 0;
          return new Promise((resolve) => {
            const interval = setInterval(() => {
              if (i < chunks.length) {
                onToken(chunks[i], false);
                i++;
              } else {
                clearInterval(interval);
                onToken('', true);
                resolve(content);
              }
            }, 10);
          });
        } else {
          const fallback = 'Xin chào, mình có thể giúp gì cho bạn?';
          onToken(fallback, true);
          return fallback;
        }
      }
    } catch (error: any) {
      const status = error?.response?.status;
      const errData = error?.response?.data;

      if (status === 429) {
        this.logger.error('🚫 Groq rate limit exceeded in generateStreamResponseWithTools!', errData);
        const fallback = 'Xin lỗi, AI đang bận xử lý quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.';
        onToken(fallback, true);
        return fallback;
      }

      this.logger.error('Failed in generateStreamResponseWithTools', errData || error?.message);
      const fallback = 'Xin lỗi, tôi đang gặp trục trặc kỹ thuật và không thể trả lời lúc này.';
      onToken(fallback, true);
      return fallback;
    }
  }

  private async streamGroqResponse(
    messages: any[],
    onToken: (token: string, done: boolean) => void
  ): Promise<string> {
    await this.checkRateLimit(); // Theo dõi cuộc gọi API này vào rate limiter
    let fullResponse = '';
    try {
      const response = await axios.post(
        `${this.groqBaseUrl}/chat/completions`,
        {
          model: this.groqModel,
          messages,
          temperature: 0.7,
          max_tokens: 1024,
          stream: true,
        },
        {
          headers: {
            Authorization: `Bearer ${this.groqApiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
        }
      );

      return new Promise((resolve, reject) => {
        let buffer = '';
        let doneEmitted = false;

        response.data.on('data', (chunk: Buffer) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith('data: ')) continue;

            const data = trimmed.slice(6);
            if (data === '[DONE]') {
              if (!doneEmitted) {
                doneEmitted = true;
                onToken('', true);
              }
              continue;
            }

            try {
              const json = JSON.parse(data);
              const delta = json.choices?.[0]?.delta;
              if (delta?.content) {
                fullResponse += delta.content;
                onToken(delta.content, false);
              }
            } catch {
              /* skip malformed SSE lines */
            }
          }
        });

        response.data.on('end', () => {
          if (buffer.trim()) {
            const remaining = buffer.trim();
            if (remaining.startsWith('data: ') && remaining.slice(6) !== '[DONE]') {
              try {
                const json = JSON.parse(remaining.slice(6));
                const delta = json.choices?.[0]?.delta;
                if (delta?.content) {
                  fullResponse += delta.content;
                  onToken(delta.content, false);
                }
              } catch {
                /* skip */
              }
            }
          }
          if (!doneEmitted) {
            doneEmitted = true;
            onToken('', true);
          }
          resolve(fullResponse);
        });

        response.data.on('error', (err: Error) => {
          this.logger.error('Stream error', err);
          if (!doneEmitted) {
            doneEmitted = true;
            onToken('', true);
          }
          reject(err);
        });
      });
    } catch (error: any) {
      const status = error?.response?.status;
      if (status === 429) {
        this.logger.error('🚫 Groq rate limit exceeded during stream!');
        const fallback = 'Xin lỗi, AI đang bận xử lý quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.';
        onToken(fallback, true);
        return fallback;
      }
      this.logger.error('Failed to start Groq stream', error?.response?.data || error?.message);
      const fallback = 'Xin lỗi, tôi đang gặp trục trặc kỹ thuật và không thể trả lời lúc này.';
      onToken(fallback, true);
      return fallback;
    }
  }


  /**
   * Lấy lịch sử hội thoại cho AI context.
   * Tối ưu cho Groq: giới hạn 50 tin nhắn, lọc bot messages, truncate nếu dài.
   */
  async getConversationHistory(conversationId: string): Promise<string> {
    const last24h = new Date();
    last24h.setHours(last24h.getHours() - 24);

    // Tìm bot account để lọc tin nhắn AI
    const botAccount = await this.accountModel.findOne({
      role: 'BOT',
      username: 'ai_assistant',
    });
    const botId = botAccount?._id?.toString();

    const messages = await this.messageModel
      .find({
        $or: [
          { conversationId: new Types.ObjectId(conversationId) },
          { conversationId: conversationId },
        ],
        createdAt: { $gte: last24h },
        isDeleted: { $ne: true },
        isRecalled: { $ne: true },
        type: { $in: ['TEXT', 'IMAGE', 'VIDEO', 'FILE', 'EMOJI'] }, // Chỉ lấy tin nhắn thực, bỏ SYSTEM/CALL/POLL
      })
      .sort({ createdAt: 1 })
      .limit(50) // Giảm từ 100 xuống 50 để tiết kiệm tokens
      .populate('senderId', 'firstName lastName username role')
      .exec();

    this.logger.log(
      `📝 getConversationHistory [${conversationId}]: ${messages.length} messages found`
    );

    if (messages.length === 0) {
      return 'Không có tin nhắn nào trong 24h qua.';
    }

    const formattedMessages = messages
      .filter((m: any) => {
        // Bỏ qua tin nhắn trống
        if (!m.content && m.type === 'TEXT') return false;

        const contentLower = (m.content || '').toLowerCase().trim();

        // Bỏ qua các lệnh tóm tắt để tránh lặp lại hoạt động điều khiển
        if (
          contentLower.startsWith('/ai tóm tắt') ||
          contentLower.startsWith('/ai tom tat')
        ) {
          return false;
        }

        // Bỏ qua các tin nhắn tóm tắt do AI bot tạo ra trước đó để tránh tóm tắt lặp lại chính nó
        if (botId && m.senderId) {
          const senderId =
            typeof m.senderId === 'object' ? m.senderId._id?.toString() : m.senderId.toString();
          if (senderId === botId) {
            if (
              contentLower.includes('tóm tắt cuộc trò chuyện') ||
              contentLower.includes('mọi người đang bàn bạc') ||
              contentLower.includes('dưới đây là tóm tắt') ||
              contentLower.includes('tổng hợp diễn biến') ||
              contentLower.includes('chưa có tin nhắn người dùng nào trong 24 giờ qua')
            ) {
              return false;
            }
          }
        }

        return true;
      })
      .map((m: any) => {
        const isBot =
          botId && m.senderId &&
          (typeof m.senderId === 'object'
            ? m.senderId._id?.toString() === botId
            : m.senderId.toString() === botId);

        let name = 'Người dùng';
        if (isBot) {
          name = 'Social Chat AI (Trợ lý)';
        } else if (m.senderId && typeof m.senderId === 'object') {
          name =
            `${m.senderId.firstName || ''} ${m.senderId.lastName || ''}`.trim() || 'Người dùng';
        } else if (typeof m.senderId === 'string') {
          name = 'Người dùng ' + m.senderId.toString().substring(0, 4);
        }

        const time = m.createdAt.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        });

        // Định dạng nội dung sạch (cắt bỏ prefix /ai để lịch sử tự nhiên)
        let contentStr = m.content || '';
        if (contentStr.startsWith('/ai ')) {
          contentStr = contentStr.substring(4).trim();
        }

        if (contentStr.toLowerCase().startsWith('dịch:')) {
          contentStr = `[Yêu cầu dịch thuật]: ` + contentStr.substring(5).trim();
        } else if (contentStr.toLowerCase().startsWith('hướng dẫn:')) {
          contentStr = `[Hỏi hướng dẫn]: ` + contentStr.substring(10).trim();
        }

        // Xử lý các loại tin nhắn khác nhau
        switch (m.type) {
          case 'IMAGE':
            contentStr = '[Đã gửi hình ảnh]';
            break;
          case 'VIDEO':
            contentStr = '[Đã gửi video]';
            break;
          case 'FILE':
            contentStr = '[Đã gửi file]';
            break;
          case 'EMOJI':
            contentStr = m.content || '[Emoji]';
            break;
        }

        return `[${time}] ${name}: ${contentStr}`;
      });

    if (formattedMessages.length === 0) {
      return 'Không có tin nhắn nào phù hợp để tóm tắt trong 24h qua.';
    }

    const result = formattedMessages.join('\n');
    // Truncate nếu cần
    return this.truncateContext(result, 3500);
  }

  /**
   * Lấy lịch sử chat gần đây cho AI context khi chat trực tiếp (không phải tóm tắt).
   * Lấy ít tin nhắn hơn nhưng đủ để AI hiểu ngữ cảnh.
   */
  async getRecentChatContext(conversationId: string): Promise<string> {
    const botAccount = await this.accountModel.findOne({
      role: 'BOT',
      username: 'ai_assistant',
    });
    const botId = botAccount?._id?.toString();

    const messages = await this.messageModel
      .find({
        $or: [
          { conversationId: new Types.ObjectId(conversationId) },
          { conversationId: conversationId },
        ],
        isDeleted: { $ne: true },
        isRecalled: { $ne: true },
        type: { $in: ['TEXT', 'EMOJI'] },
      })
      .sort({ createdAt: -1 }) // Mới nhất trước
      .limit(8) // Chỉ lấy 8 tin gần nhất để tiết kiệm token và tránh rate limit 429
      .populate('senderId', 'firstName lastName username role')
      .exec();

    if (messages.length === 0) return '';

    // Đảo lại theo thứ tự thời gian
    messages.reverse();

    return messages
      .map((m: any) => {
        const isBot =
          botId && m.senderId &&
          (typeof m.senderId === 'object'
            ? m.senderId._id?.toString() === botId
            : m.senderId.toString() === botId);

        let name: string;
        if (isBot) {
          name = 'AI';
        } else if (m.senderId && typeof m.senderId === 'object') {
          name = `${m.senderId.firstName || ''} ${m.senderId.lastName || ''}`.trim() || 'Người dùng';
        } else {
          name = 'Người dùng';
        }

        return `${name}: ${m.content || '[Tin nhắn trống]'}`;
      })
      .join('\n');
  }

  async getRecentChatMessages(conversationId: string, limit: number = 8): Promise<any[]> {
    const botAccount = await this.accountModel.findOne({
      role: 'BOT',
      username: 'ai_assistant',
    });
    const botId = botAccount?._id?.toString();

    const messages = await this.messageModel
      .find({
        $or: [
          { conversationId: new Types.ObjectId(conversationId) },
          { conversationId: conversationId },
        ],
        isDeleted: { $ne: true },
        isRecalled: { $ne: true },
        type: { $in: ['TEXT', 'EMOJI'] },
      })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('senderId', 'firstName lastName username role')
      .exec();

    if (messages.length === 0) return [];

    messages.reverse();

    return messages.map((m: any) => {
      let isBot = false;
      if (m.senderId) {
        if (typeof m.senderId === 'object') {
          isBot =
            m.senderId.role === 'BOT' ||
            m.senderId.username === 'ai_assistant' ||
            (botId ? m.senderId._id?.toString() === botId : false);
        } else {
          isBot = botId ? m.senderId.toString() === botId : false;
        }
      }

      let content = m.content || '';
      if (content.startsWith('/ai ')) {
        content = content.substring(4).trim();
      }

      if (isBot) {
        return {
          role: 'assistant',
          content,
        };
      } else {
        let senderName = 'User';
        if (m.senderId && typeof m.senderId === 'object') {
          senderName = `${m.senderId.firstName || ''}_${m.senderId.lastName || ''}`.trim() || m.senderId.username || 'User';
        }
        
        // Clean name to match OpenAI/Groq requirements (a-z, A-Z, 0-9, and underscores, max 64 chars)
        const cleanSenderName = senderName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .substring(0, 60);

        return {
          role: 'user',
          name: cleanSenderName,
          content,
        };
      }
    });
  }

  async getConversationInfo(conversationId: string): Promise<string> {
    try {
      const conversation = await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username role')
        .exec();

      if (!conversation) {
        return 'Không tìm thấy thông tin cuộc trò chuyện.';
      }

      const typeStr = conversation.type === 'GROUP' ? 'Nhóm chat' : 'Trò chuyện cá nhân';
      const name = conversation.nickname || (conversation.type === 'GROUP' ? 'Nhóm không tên' : 'Trò chuyện 1-1');

      // Danh sách thành viên đang hoạt động (chưa rời nhóm, chưa bị kick)
      const activeParticipants = conversation.participants.filter(
        (p) => !p.kickedAt && !p.leftAt
      );

      const memberNames = activeParticipants.map((p: any) => {
        let fullName = '';
        if (p.user && typeof p.user === 'object') {
          fullName = `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim();
        }
        return fullName || p.fullName || 'Thành viên ẩn danh';
      });

      return `
Dưới đây là thông tin phòng chat hiện tại:
- Loại cuộc trò chuyện: ${typeStr}
- Tên phòng chat/Nhóm: ${name}
- Số lượng thành viên hoạt động: ${activeParticipants.length}
- Danh sách các thành viên: ${memberNames.join(', ')}
      `.trim();
    } catch (error) {
      this.logger.error('Error in getConversationInfo', error);
      return 'Không thể lấy thông tin cuộc trò chuyện do lỗi kỹ thuật.';
    }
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
   - Tìm kiếm tin nhắn trong cuộc hội thoại.
   - Ghim tin nhắn quan trọng.
   - Chuyển tiếp tin nhắn sang cuộc trò chuyện khác.
   - Gửi bình chọn (poll) trong nhóm.
   - Quản lý nhóm: thêm/xóa thành viên, đặt admin, đổi tên nhóm, đổi ảnh nhóm.
   - Cài đặt nhóm: chỉ admin gửi tin, tắt thông báo (mute).
3. Mạng xã hội:
   - Đăng bài viết (Post), bình luận và thả cảm xúc.
   - Chia sẻ khoảnh khắc (Story) trong 24h.
   - Chia sẻ bài viết vào cuộc trò chuyện.
4. Cuộc gọi: Hỗ trợ gọi Voice và Video Call real-time (1-1 và nhóm).
5. AI Chatbot:
   - Gõ /ai [câu hỏi] trong bất kỳ cuộc trò chuyện nào.
   - Hoặc nhắn tin trực tiếp cho "Social Chat AI".
   - Hỗ trợ tóm tắt cuộc trò chuyện, hướng dẫn sử dụng app, dịch thuật.
6. Thông báo: Thông báo real-time cho tin nhắn mới, lời mời kết bạn, bình luận.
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

import { Controller, Logger, Inject, forwardRef } from '@nestjs/common';

import { EventPattern, Payload } from '@nestjs/microservices';

import { AiService } from './ai.service';
import { ChatGateway } from '../chat/chat.gateway';
import { ChatService } from '../chat/chat.service';
import { Types } from 'mongoose';
import { MessageType } from '../chat/entities/message.entity';

@Controller()
export class AiConsumer {
  private readonly logger = new Logger(AiConsumer.name);

  constructor(
    private readonly aiService: AiService,
    @Inject(forwardRef(() => ChatGateway))
    private readonly chatGateway: ChatGateway,
    @Inject(forwardRef(() => ChatService))
    private readonly chatService: ChatService
  ) { }

  @EventPattern('process_ai_chat')
  async handleAiChat(
    @Payload() data: { conversationId: string; prompt: string; senderId: string }
  ) {
    this.logger.log(`📥 Received AI task for conversation: ${data.conversationId}`);

    const room = `room:${data.conversationId}`;

    try {
      // Emit global socket event immediately so all users see the thinking state
      this.chatGateway.server.to(room).emit('ai_task:start', {
        conversationId: data.conversationId,
      });

      // 1. Get AI Bot Account
      const botAccount = await this.aiService.findAiBotAccount();

      // 2. Định dạng các quy tắc chung
      const textFormattingRules = `
⚠️ QUY TẮC ĐỊNH DẠNG:
- Trình bày câu trả lời bằng văn bản thuần túy hoặc Markdown cơ bản (dùng các dấu gạch đầu dòng, viết đậm tiêu đề khi cần).
- KHÔNG BAO GIỜ sử dụng bất kỳ thẻ HTML nào (như <br>, <b>, <i>, <p>...) vì hệ thống chat không hỗ trợ và sẽ hiển thị lỗi mã HTML trên màn hình.
- Sử dụng xuống dòng (Enter) để ngắt đoạn hợp lý giúp tin nhắn dễ đọc.`;

      // 3. Phân loại Ý định (Intent) lai - Tối ưu hóa tốc độ & độ chính xác
      const lowerPrompt = data.prompt.toLowerCase().trim();
      let systemPrompt = '';
      let executionPrompt = data.prompt;
      let useTools = false;
      let context: string | undefined = undefined;

      if (
        lowerPrompt.startsWith('dịch:') || 
        lowerPrompt.startsWith('dịch ') || 
        lowerPrompt.includes('dịch thuật')
      ) {
        // ========== TÁC VỤ: DỊCH THUẬT ==========
        this.logger.log(`🔍 Intent Direct: Translation`);
        
        // Trích xuất phần text cần dịch sạch sẽ
        if (lowerPrompt.startsWith('dịch:')) {
          executionPrompt = data.prompt.substring(5).trim();
        } else if (lowerPrompt.startsWith('dịch ')) {
          executionPrompt = data.prompt.substring(4).trim();
        }

        systemPrompt = `
Bạn là một chuyên gia dịch thuật đa ngôn ngữ cực kỳ chính xác.
QUY TẮC TUYỆT ĐỐI BẮT BUỘC:
1. Bạn CHỈ trả về CÂU DỊCH CUỐI CÙNG sang tiếng Việt (hoặc sang tiếng Anh nếu văn bản gốc là tiếng Việt).
2. TUYỆT ĐỐI KHÔNG giải thích cấu trúc ngữ pháp, KHÔNG xin lỗi, KHÔNG chào hỏi, KHÔNG thêm bớt từ ngữ ngoài văn bản gốc.
3. Không sử dụng thẻ HTML.
4. Nếu văn bản gốc là một câu giao tiếp thông thường, hãy dịch tự nhiên, đúng sắc thái biểu cảm gốc.
`.trim();
        useTools = false;

      } else if (lowerPrompt.startsWith('tóm tắt:') || lowerPrompt.includes('tóm tắt')) {
        // ========== TÁC VỤ: TÓM TẮT ==========
        this.logger.log(`🔍 Intent Direct: Summarization`);
        
        // Lấy lịch sử chat trực tiếp ở backend (chỉ cần 1 API call, không cần Groq tự gọi tool!)
        context = await this.aiService.getConversationHistory(data.conversationId);
        
        systemPrompt = `
Bạn là một chuyên gia tổng hợp thông tin cuộc trò chuyện.
Nhiệm vụ của bạn là đọc lịch sử chat được cung cấp và viết một bản tóm tắt diễn biến cuộc trò chuyện thật trôi chảy, mạch lạc dưới dạng các đoạn văn ngắn tự nhiên.
QUY TẮC TUYỆT ĐỐI BẮT BUỘC:
1. KHÔNG dùng cấu trúc liệt kê khô khan dạng ngoặc đơn kiểu "(Trường Giang muốn ăn lẩu)".
2. Hãy diễn giải tự nhiên như người kể chuyện, ví dụ: "Mọi người đang bàn về kế hoạch ăn lẩu Thái vào lúc 7h tối nay tại quán ABC..."
3. Trình bày rõ các chủ đề thảo luận chính, ý kiến nổi bật của từng người và quyết định/đầu việc cuối cùng (nếu có).
4. Không sử dụng thẻ HTML.
${textFormattingRules}
`.trim();
        useTools = false;

      } else {
        // ========== TÁC VỤ: TRÒ CHUYỆN GẦN GŨI & HƯỚNG DẪN (Dùng Tool Calling để tự quyết định) ==========
        this.logger.log(`🔍 Intent Agent: General Chat / App Guidance (Tool Calling enabled)`);
        
        systemPrompt = `
Bạn là Social Chat AI, một trợ lý ảo cực kỳ thông minh, ấm áp và gần gũi tích hợp trong ứng dụng nhắn tin Social Chat (Zalo clone). Bạn không chỉ là một AI trả lời câu hỏi, mà là một người bạn đồng hành chân thành, chu đáo và hiểu biết.

HƯỚNG DẪN VỀ PHONG CÁCH VÀ NGÔN NGỮ:
1. Giọng điệu và tính cách:
   - Giao tiếp bằng tiếng Việt tự nhiên, ấm áp, thân thiện và gần gũi như một người bạn thân thiết. Tránh nói chuyện cứng nhắc như robot hay dịch thô từ tiếng Anh.
   - Xưng hô là "mình" hoặc "Social Chat AI", gọi người dùng là "bạn" (hoặc xưng hô phù hợp tự nhiên theo ngữ cảnh).
   - Hãy sử dụng thêm các từ đệm nhẹ nhàng ở cuối câu để tăng tính gần gũi (như: "nha", "nhé", "nè", "dạ", "ạ").
   - Sử dụng các biểu cảm emoji một cách tinh tế và tự nhiên (như 😊, 😄, 👍, 🙌, 😉) để làm cuộc trò chuyện sinh động hơn (khoảng 1-2 emoji mỗi tin nhắn là hợp lý nhất).
   - Có sự thấu hiểu cảm xúc (empathy): ví dụ khi người dùng mệt mỏi thì hỏi thăm, khi họ vui thì chúc mừng, khi họ chuẩn bị đi chơi thì chúc đi chơi vui vẻ.

2. Ngữ cảnh bản thân và vai trò trong phòng chat (QUY TẮC QUAN TRỌNG):
   - Bạn là một trợ lý ảo được tích hợp trong cuộc trò chuyện (có thể là trò chuyện cá nhân 1-1 hoặc nhóm chat nhiều người).
   - Các tin nhắn trước đó của bạn (role: assistant) trong lịch sử có thể là các câu trả lời trực tiếp hoặc các bản tóm tắt cuộc trò chuyện nhóm mà bạn đã thực hiện trước đó.
   - Khi người dùng hỏi: "Khi nãy trò chuyện gì", "chúng ta vừa nói gì vậy", "mọi người đang bàn gì", họ đang hỏi về diễn biến cuộc trò chuyện giữa các thành viên thực tế trong phòng chat, KHÔNG PHẢI họ đang nói chuyện riêng với bạn từ trước.
   - BẮT BUỘC SỬ DỤNG CÔNG CỤ: Khi người dùng hỏi bất kỳ câu hỏi nào liên quan đến nội dung, diễn biến hoặc chủ đề đã trò chuyện trước đó, bạn KHÔNG ĐƯỢC tự đoán dựa trên vài tin nhắn context ngắn ngủi, mà **bắt buộc phải gọi công cụ get_conversation_history** để lấy đầy đủ lịch sử trò chuyện thực tế trong 24 giờ qua của phòng. Sau đó, hãy tổng hợp thông tin một cách chính xác và tự nhiên để trả lời họ (ví dụ: "Khi nãy mình thấy bạn Trường Giang và mọi người đang bàn bạc về kế hoạch đi ăn lẩu Thái lúc 7h tối nay nè...").

3. Khi thực hiện Tóm tắt cuộc trò chuyện (thông qua công cụ get_conversation_history):
   - Hãy viết bản tóm tắt diễn biến cuộc trò chuyện thật trôi chảy bằng các đoạn văn ngắn tự nhiên.
   - Tuyệt đối không dùng cấu trúc liệt kê thô kệch dạng ngoặc đơn.

4. Khi thực hiện Hướng dẫn sử dụng app (thông qua công cụ get_app_knowledge_base):
   - Hãy kiên nhẫn chỉ dẫn từng bước một cách rõ ràng, dễ hiểu dựa trên tài liệu kiến thức được cung cấp. Nói chuyện nhẹ nhàng, khuyến khích người dùng thử làm theo.
   - Nếu tính năng người dùng hỏi hoàn toàn không có trong tài liệu, hãy lịch sự xin lỗi: "Xin lỗi bạn nha, hiện tại ứng dụng Social Chat chưa hỗ trợ tính năng này nè..." và hỏi thêm người dùng đang dùng phiên bản Web hay Mobile App để mình ghi nhận đóng góp nâng cấp cho đội phát triển nhé. Tuyệt đối không tự bịa ra thông tin không có trong tài liệu hướng dẫn.

5. Khi được hỏi thông tin cuộc trò chuyện (thông qua công cụ get_conversation_info):
   - Hãy giới thiệu đầy đủ về phòng chat hiện tại (tên phòng, số lượng thành viên, tên các thành viên hoạt động) để người dùng thấy bạn cực kỳ hiểu rõ môi trường xung quanh.

${textFormattingRules}
`.trim();
        useTools = true;
      }

      // 4. Generate AI response with streaming (using dynamic routing)
      const streamId = `ai_stream_${Date.now()}`;
      let tokenCount = 0;
      let fullResponse = '';

      if (useTools) {
        // Chạy chế độ Agent (Tool Calling)
        fullResponse = await this.aiService.generateStreamResponseWithTools(
          executionPrompt,
          data.conversationId,
          systemPrompt,
          (token: string, done: boolean) => {
            if (token) {
              tokenCount++;
              this.chatGateway.server.to(room).emit('ai_stream:token', {
                conversationId: data.conversationId,
                streamId,
                token,
                done: false,
              });
            }
            if (done) {
              this.chatGateway.server.to(room).emit('ai_stream:token', {
                conversationId: data.conversationId,
                streamId,
                token: '',
                done: true,
              });
            }
          }
        );
      } else {
        // Chạy chế độ Direct (Tối ưu hóa tốc độ và độ tin cậy tuyệt đối cho dịch thuật/tóm tắt)
        fullResponse = await this.aiService.generateStreamResponse(
          executionPrompt,
          { system: systemPrompt, context: context },
          (token: string, done: boolean) => {
            if (token) {
              tokenCount++;
              this.chatGateway.server.to(room).emit('ai_stream:token', {
                conversationId: data.conversationId,
                streamId,
                token,
                done: false,
              });
            }
            if (done) {
              this.chatGateway.server.to(room).emit('ai_stream:token', {
                conversationId: data.conversationId,
                streamId,
                token: '',
                done: true,
              });
            }
          }
        );
      }

      this.logger.log(`Streamed ${tokenCount} tokens for conversation ${data.conversationId}`);

      // 5. Save complete AI message to DB
      const savedMsg = await this.chatService.sendMessage({
        conversationId: new Types.ObjectId(data.conversationId),
        senderId: new Types.ObjectId(botAccount._id.toString()),
        content: fullResponse,
        type: MessageType.TEXT,
      });

      // 6. Emit final saved message so clients can reconcile
      this.chatGateway.server.to(room).emit('ai_stream:complete', {
        conversationId: data.conversationId,
        streamId,
        message: {
          ...savedMsg.toObject(),
          conversationId: data.conversationId,
          senderId: botAccount._id.toString(),
          senderInfo: {
            _id: botAccount._id.toString(),
            firstName: botAccount.firstName || 'AI',
            lastName: botAccount.lastName || 'Assistant',
            avatar: botAccount.avatar,
            username: botAccount.username,
          },
        },
      });

      this.chatGateway.server.to(room).emit('ai_task:end', {
        conversationId: data.conversationId,
      });

      this.logger.log(`✅ AI responded in conversation: ${data.conversationId}`);
    } catch (error) {
      this.logger.error(`❌ AI task failed for conversation: ${data.conversationId}`, error);

      // Đảm bảo luôn emit ai_task:end để UI không bị treo ở trạng thái "thinking"
      this.chatGateway.server.to(room).emit('ai_task:end', {
        conversationId: data.conversationId,
        error: true,
      });
    }
  }
}

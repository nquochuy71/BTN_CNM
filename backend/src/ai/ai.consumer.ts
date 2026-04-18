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

    // Emit global socket event immediately so all users see the thinking state
    this.chatGateway.server.to(`room:${data.conversationId}`).emit('ai_task:start', {
      conversationId: data.conversationId,
    });

    // 1. Get AI Bot Account
    const botAccount = await this.aiService.findAiBotAccount();

    // 2. Determine Intent and Get Context
    const lowerPrompt = data.prompt.toLowerCase();
    let context = '';
    const htmlFormattingRules = `
⚠️ BẮT BUỘC: Bạn PHẢI định dạng câu trả lời bằng mã HTML cơ bản (trình duyệt không hiểu Markdown).
- Bôi đậm: <b>nội dung</b>
- In nghiêng: <i>nội dung</i>
- Xuống dòng: DUY NHẤT dùng HTML <br> để xuống dòng, KHÔNG DÙNG NGUYÊN text enter.
- Cấu trúc: Dùng <p>, <ul>, <li> nếu liệt kê mục dài. 
LUÔN tuân thủ điều này!`;

    let systemPrompt = `Bạn là trợ lý AI thông minh mang tên Social Chat AI (giống Zalo). Hỗ trợ bằng Tiếng Việt ngắn gọn, súc tích.${htmlFormattingRules}`;

    if (lowerPrompt.startsWith('tóm tắt:') || lowerPrompt.includes('tóm tắt')) {
      this.logger.log(`🔍 Intent: Summarization for conversation ${data.conversationId}`);
      context = await this.aiService.getConversationHistory(data.conversationId);
      systemPrompt = `
Bạn là một chuyên gia tổng hợp thông tin cuộc hội thoại.
BA QUY TẮC TUYỆT ĐỐI BẮT BUỘC:
1. KHÔNG liệt kê hay đề cập đến các mốc thời gian (vd: "lúc 08:00").
2. KHÔNG thuật lại từng câu nói cụ thể. Chỉ tóm gọn chủ đề bao quát. 
   - LƯU Ý ĐẶC BIỆT: Nếu cuộc hội thoại cực kỳ ngắn gọn (ví dụ chỉ có vài lời chào hỏi, hỏi thăm xã giao hằng ngày như "Chào bạn", "Tôi thích code", "Nhắn gửi"), BẠN CŨNG KHÔNG ĐƯỢC TỪ CHỐI TÓM TẮT. Hãy tóm tắt nó thành các chủ đề chung nhất như "Hỏi thăm sức khỏe", "Sở thích cá nhân", "Chào hỏi". KHÔNG BAO GIỜ được nói "Do không có thông tin cụ thể...". 
3. BẮT BUỘC SỬ DỤNG cấu trúc thẻ HTML chuẩn (vì trình duyệt phía client không nhận diện định dạng Markdown). Không bọc trong block code \`\`\`html \`\`\`.

Hãy làm theo ĐÚNG FORMAT HTML sau:

<p><strong>📌 Các chủ đề chính:</strong></p>
<ul>
  <li><strong>[Tên chủ đề 1]:</strong> (Tóm tắt ngắn gọn)</li>
  <li><strong>[Tên chủ đề 2]:</strong> (Tóm tắt ngắn gọn)</li>
</ul>

<br />
<p><strong>🎯 Quyết định nếu có:</strong></p>
<ul>
  <li>(Nêu rõ các quyết định cuối cùng, bài tập/nhiệm vụ được giao. Nếu không có hãy ghi rõ "Cuộc trò chuyện mang tính chất xã giao, chưa có quyết định cụ thể nào.")</li>
</ul>

PHẢI bắt đầu ngay với chuỗi HTML, không kèm các lời dẫn dài dòng và sử dụng tiếng Việt.
`.trim();
    } else if (
      lowerPrompt.startsWith('hướng dẫn:') ||
      lowerPrompt.includes('hướng dẫn') ||
      lowerPrompt.includes('cách dùng')
    ) {
      this.logger.log(`🔍 Intent: App Guidance`);
      systemPrompt = `Bạn là trợ lý giải đáp ứng dụng Social Chat. HÃY SUY NGHĨ TỪNG BƯỚC:
1. Đọc và Rà soát kỹ phần KIẾN THỨC (Knowledge Base) đã được cung cấp. NẾU TÍNH NĂNG ĐÓ CÓ trong Kiến thức (ví dụ: Khóa RSA, Gọi Video, Thu hồi tin nhắn...), hãy hướng dẫn chi tiết theo đúng Kiến thức.
2. NẾU VÀ CHỈ NẾU tính năng đó HOÀN TOÀN KHÔNG CÓ trong phần Kiến thức (ví dụ: đổi hình nền, mini game), TUYỆT ĐỐI KHÔNG ĐƯỢC TỰ BỊA RA KIẾN THỨC NGOÀI, mà hãy trung thực trả lời: "Xin lỗi bạn, hiện tại ứng dụng Social Chat chưa có tính năng này". ĐỒNG THỜI hãy hỏi thêm người dùng: "Bạn đang trải nghiệm phiên bản Web hay Mobile App để mình ghi nhận và tư vấn sát hơn?".
Luân phiên dùng các gạch đầu dòng rõ ràng để dễ đọc.${htmlFormattingRules}`;
    } else if (lowerPrompt.startsWith('dịch:') || lowerPrompt.includes('dịch thuật')) {
      this.logger.log(`🔍 Intent: Translation`);
      systemPrompt = `Bạn là chuyên gia dịch thuật đa ngôn ngữ. Chỉ trả về CÂU DỊCH CUỐI CÙNG, không giải thích dài dòng.${htmlFormattingRules}`;
    }

    // 3. Generate AI response with streaming
    const room = `room:${data.conversationId}`;
    const streamId = `ai_stream_${Date.now()}`;
    let tokenCount = 0;

    const fullResponse = await this.aiService.generateStreamResponse(
      data.prompt,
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

    this.logger.log(`Streamed ${tokenCount} tokens for conversation ${data.conversationId}`);

    // 4. Save complete AI message to DB
    const savedMsg = await this.chatService.sendMessage({
      conversationId: new Types.ObjectId(data.conversationId),
      senderId: new Types.ObjectId(botAccount._id.toString()),
      content: fullResponse,
      type: MessageType.TEXT,
    });

    // 5. Emit final saved message so clients can reconcile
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
  }
}

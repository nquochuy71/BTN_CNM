import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ChatService } from './chat.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { UserInfo } from '../../decorators/customize';
import { ChatGateway } from './chat.gateway';
import { ConversationService } from '../conversation/conversation.service';
import { MediaUploadService } from '../media-upload/media-upload.service';

const CHAT_UPLOAD_MAX_FILE_SIZE = 50 * 1024 * 1024;
const CHAT_UPLOAD_MAX_FILES = 10;
const chatUploadMulterOptions = {
  storage: memoryStorage(),
  limits: {
    fileSize: CHAT_UPLOAD_MAX_FILE_SIZE,
    files: CHAT_UPLOAD_MAX_FILES,
  },
};

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
    private readonly conversationService: ConversationService,
    private readonly mediaUploadService: MediaUploadService
  ) {}

  @Post('/messages')
  sendMessageByConversationId(@Body() createMessageDto: CreateMessageDto) {
    return this.chatService.sendMessage(createMessageDto);
  }

  @Post('/upload')
  @UseInterceptors(FileInterceptor('file', chatUploadMulterOptions))
  async uploadChatFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    return this.mediaUploadService.uploadFile(file, 'chat');
  }

  @Post('/upload-multiple')
  @UseInterceptors(FilesInterceptor('files', CHAT_UPLOAD_MAX_FILES, chatUploadMulterOptions))
  async uploadChatFiles(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    return this.mediaUploadService.uploadMultiple(files, 'chat');
  }

  @Put('/conversations/:id/read')
  async markAsRead(
    @Param('id') conversationId: string,
    @UserInfo() user: any,
    @Body() body?: { messageId?: string }
  ) {
    const userId = user._id.toString();
    const result = await this.chatService.markAsRead(conversationId, userId, body?.messageId);

    const conversationUpdated = await this.conversationService.resetUnreadCount(
      conversationId,
      userId
    );

    const readerUser = result.readStatus
      ? {
          _id: (result.readStatus.userId as any)._id.toString(),
          firstName: (result.readStatus.userId as any).firstName,
          lastName: (result.readStatus.userId as any).lastName,
          avatar: (result.readStatus.userId as any).avatar,
        }
      : null;

    if (this.chatGateway.server) {
      const unreadCount =
        conversationUpdated?.unreadCount instanceof Map
          ? Object.fromEntries(conversationUpdated.unreadCount.entries())
          : conversationUpdated?.unreadCount ?? {};

      this.chatGateway.server.to(`room:${conversationId}`).emit('message:read:updated', {
        conversationId: conversationId,
        readBy: readerUser,
        readByUserId: userId,
        modifiedCount: result.modifiedCount,
        lastReadMessageId: result.lastReadMessageId,
        readStatus: result.readStatus,
      });

      this.chatGateway.server.to(`room:${conversationId}`).emit('conversation:unread:reset', {
        conversationId: conversationId,
        unreadCount,
      });

      this.chatGateway.server.to(`user:${userId}`).emit('conversation:unread:update', {
        conversationId: conversationId,
        unreadCount: 0,
      });
    }

    return result;
  }

  @Get('/messages/:id')
  findAllMessagesByConversationId(
    @Param('id') conversationId: string,
    @UserInfo() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
    @Query('after') after?: string
  ) {
    return this.chatService.findAllMessagesByConversationId(
      conversationId,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 15,
      before,
      user._id.toString(), // Passed user ID to check deletedAt
      after
    );
  }

  @Get('/messages/:id/around/:messageId')
  getMessagesAround(
    @Param('id') conversationId: string,
    @Param('messageId') messageId: string,
    @Query('limit') limit?: string
  ) {
    return this.chatService.getMessagesAround(
      conversationId,
      messageId,
      limit ? parseInt(limit) : 30
    );
  }

  @Get('/messages/:id/media')
  findMediaMessages(
    @Param('id') conversationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('senderId') senderId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.chatService.findMediaMessages(
      conversationId,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 20,
      {
        senderId,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      }
    );
  }

  @Get('/messages/:id/files')
  findFileMessages(
    @Param('id') conversationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('senderId') senderId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string
  ) {
    return this.chatService.findFileMessages(
      conversationId,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 20,
      {
        senderId,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        search,
      }
    );
  }

  @Get('/messages/:id/links')
  findLinkMessages(
    @Param('id') conversationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('senderId') senderId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string
  ) {
    return this.chatService.findLinkMessages(
      conversationId,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 20,
      {
        senderId,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        search,
      }
    );
  }

  @Get('/messages/:id/search')
  searchMessages(
    @Param('id') conversationId: string,
    @Query('q') query: string,
    @Query('senderId') senderId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.chatService.searchMessages(
      conversationId,
      query,
      {
        senderId,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      },
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 20
    );
  }

  @Get('/:id')
  findOne(@Param('id') id: string) {
    return this.chatService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateMessageDto: UpdateMessageDto) {
    return this.chatService.update(id, updateMessageDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @UserInfo() user: any) {
    return this.chatService.deleteMessage(id, user._id.toString());
  }
}

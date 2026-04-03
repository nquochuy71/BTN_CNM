import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';
import { UserInfo } from 'decorators/customize';
import { Account } from 'src/account/entities/account.entity';

@Controller('conversation')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  @Post()
  create(@Body() createConversationDto: CreateConversationDto) {
    return this.conversationService.create(createConversationDto);
  }

  @Get()
  findAll(@UserInfo() user: Account) {
    return this.conversationService.findConversationByUserId(user._id.toString());
  }

  @Get('chatbot')
  findOrCreateChatbot(@UserInfo() user: Account) {
    return this.conversationService.findOrCreateChatbotConversation(user._id.toString());
  }

  @Post('chatbot')
  createChatbotConversation(@UserInfo() user: Account) {
    return this.conversationService.findOrCreateChatbotConversation(user._id.toString());
  }

  @Get('alone')
  findOrCreateAlone(@UserInfo() user: Account, @Body() body: { targetUserId: string }) {
    if (body && body.targetUserId) {
      return this.conversationService.findOrCreateAloneConversation(user._id.toString(), body.targetUserId);
    }
    return this.conversationService.findOrCreateAloneConversation(user._id.toString());
  }

  @Post('alone')
  createAloneConversation(@UserInfo() user: Account, @Body() body: { targetUserId: string }) {
    if (body.targetUserId) {
      return this.conversationService.findOrCreateAloneConversation(user._id.toString(), body.targetUserId);
    }
    return this.conversationService.findOrCreateAloneConversation(user._id.toString());
  }

  @Post('group')
  createGroup(
    @Body() body: { memberIds: string[]; groupName?: string },
    @UserInfo() user: Account
  ) {
    return this.conversationService.createGroup(
      user._id.toString(),
      body.memberIds,
      body.groupName
    );
  }

  @Get(':id')
  findConversationByUserId(@Param('id') userId: string) {
    return this.conversationService.findConversationByUserId(userId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateConversationDto: UpdateConversationDto) {
    return this.conversationService.update(id, updateConversationDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.conversationService.remove(id);
  }

  @Post(':id/members')
  addMember(
    @Param('id') conversationId: string,
    @Body() body: { userId: string },
    @UserInfo() user: Account
  ) {
    return this.conversationService.addMember(conversationId, user._id.toString(), body.userId);
  }

  @Patch(':id/group-name')
  updateGroupName(
    @Param('id') conversationId: string,
    @Body() body: { name: string },
    @UserInfo() user: Account
  ) {
    return this.conversationService.updateGroupName(conversationId, user._id.toString(), body.name);
  }

  @Patch(':id/group-avatar')
  updateGroupAvatar(
    @Param('id') conversationId: string,
    @Body() body: { avatarUrl: string },
    @UserInfo() user: Account
  ) {
    return this.conversationService.updateGroupAvatar(
      conversationId,
      user._id.toString(),
      body.avatarUrl
    );
  }
}

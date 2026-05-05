import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';
import { UserInfo } from '../../decorators/customize';
import { Account } from '../account/entities/account.entity';

@Controller('conversation')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  @Post()
  create(@Body() createConversationDto: CreateConversationDto) {
    return this.conversationService.create(createConversationDto);
  }

  @Get()
  findAll(
    @UserInfo() user: Account,
    @Query('filter') filter?: string,
    @Query('search') search?: string,
  ) {
    return this.conversationService.findConversationByUserId(user._id.toString(), { filter, search });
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

  @Get('groups')
  findGroups(
    @UserInfo() user: Account,
    @Query('sort') sort?: string,
    @Query('search') search?: string
  ) {
    return this.conversationService.findGroupConversations(user._id.toString(), { sort, search });
  }

  @Get('join/:shortId')
  async getGroupByInviteLink(
    @Param('shortId') shortId: string,
    @UserInfo() user: Account
  ) {
    const conversation = await this.conversationService.findByShortId(shortId);
    // Return safe public info only
    const activeParticipants = (conversation.participants || []).filter(
      (p: any) => !p.kickedAt && !p.leftAt
    );
    const currentUserId = user?._id?.toString?.() || '';
    const alreadyMember = activeParticipants.some(
      (p: any) => p?.user?._id?.toString?.() === currentUserId
    );
    const conversationId = conversation._id.toString();
    const requireApproval = conversation.settings?.requireApproval || false;

    return {
      _id: conversation._id,
      conversationId,
      shortId,
      type: conversation.type,
      nickname: conversation.nickname,
      avatar: conversation.avatar,
      memberCount: activeParticipants.length,
      requireApproval,
      alreadyMember,
      members: activeParticipants.slice(0, 5).map((p: any) => ({
        _id: p.user._id,
        firstName: p.user.firstName,
        lastName: p.user.lastName,
        avatar: p.user.avatar,
      })),
    };
  }

  @Post('join/:shortId')
  async joinGroupByInviteLink(
    @Param('shortId') shortId: string,
    @Body() body: { description?: string },
    @UserInfo() user: Account
  ) {
    return this.conversationService.joinGroupByLink(shortId, user._id.toString(), body.description);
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

  @Get('detail/:id')
  findConversationDetail(
    @Param('id') conversationId: string,
    @UserInfo() user: Account
  ) {
    return this.conversationService.findConversationDetailForUser(conversationId, user._id.toString());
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

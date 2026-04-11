import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  NotFoundException,
} from '@nestjs/common';
import { RelationshipService } from './relationship.service';
import { CreateRelationshipDto } from './dto/create-relationship.dto';
import { UpdateRelationshipDto } from './dto/update-relationship.dto';
import { BlockUserDto, UnblockUserDto } from './dto/block-user.dto';
import { RelationshipStatus } from '../relationship/entities/relationship.entity';
import { UserInfo } from '../../decorators/customize';

@Controller('relationship')
export class RelationshipController {
  constructor(private readonly relationshipService: RelationshipService) {}

  // Add friend with PENDING status by default
  @Post('/add-friend')
  addFriend(@Body() createRelationshipDto: CreateRelationshipDto) {
    createRelationshipDto.status = RelationshipStatus.PENDING;
    return this.relationshipService.addFriend(createRelationshipDto);
  }

  // Cancel friend request or unfriend or rejected friend request
  @Patch('/update-status')
  updateStatusRelationship(@Body() updateRelationshipDto: UpdateRelationshipDto) {
    if (
      !updateRelationshipDto ||
      !updateRelationshipDto.status ||
      !updateRelationshipDto.userId ||
      !updateRelationshipDto.friendId
    ) {
      throw new NotFoundException('Invalid data provided');
    }
    return this.relationshipService.updateStatusRelationship(
      updateRelationshipDto?.userId.toString(),
      updateRelationshipDto?.friendId.toString(),
      updateRelationshipDto?.status.toString()
    );
  }

  // Chấp nhận kết bạn
  @Patch('/accept-friend')
  acceptFriend(@Body() updateRelationshipDto: UpdateRelationshipDto) {
    if (
      !updateRelationshipDto ||
      !updateRelationshipDto.userId ||
      !updateRelationshipDto.friendId
    ) {
      throw new NotFoundException('Invalid data provided');
    }
    return this.relationshipService.acceptFriend(
      updateRelationshipDto?.userId.toString(),
      updateRelationshipDto?.friendId.toString()
    );
  }

  // Lấy danh sách mà người dùng nhận được lời mời kết bạn
  @Get('/received-requests')
  getReceivedFriendRequests(
    @UserInfo() user: any,
    @Query('sort') sort?: string,
    @Query('search') search?: string
  ) {
    return this.relationshipService.getReceivedFriendRequests(user._id, { sort, search });
  }

  // Lấy danh sách mà người dùng gửi lời mời kết bạn
  @Get('/sent-requests')
  getSentFriendRequests(
    @UserInfo() user: any,
    @Query('sort') sort?: string,
    @Query('search') search?: string
  ) {
    return this.relationshipService.getSentFriendRequests(user._id, { sort, search });
  }

  // Gợi ý kết bạn: 10 người / lần (5 có bạn chung + 5 random, fallback random toàn bộ)
  @Get('/suggestions')
  getFriendSuggestions(
    @UserInfo() user: any,
    @Query('search') search?: string,
    @Query('limit') limit?: string
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 10;
    return this.relationshipService.getFriendSuggestions(user._id.toString(), {
      search,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 10,
    });
  }

  // Lấy danh sách bạn bè hiện tại của người dùng đang đăng nhập
  @Get('/friends')
  getFriends(
    @UserInfo() user: any,
    @Query('sort') sort?: string,
    @Query('search') search?: string
  ) {
    return this.relationshipService.getFriendsList(user._id, { sort, search });
  }

  // Lấy danh sách bạn bè của một người dùng cụ thể (theo userId)
  @Get('/friends/:userId')
  getFriendsByUserId(
    @Param('userId') userId: string,
    @Query('sort') sort?: string,
    @Query('search') search?: string
  ) {
    return this.relationshipService.getFriendsList(userId, { sort, search });
  }

  // Kiểm tra trạng thái kết bạn giữa user hiện tại và target user
  @Get('/check-friendship/:targetUserId')
  checkFriendship(@UserInfo() user: any, @Param('targetUserId') targetUserId: string) {
    return this.relationshipService.checkFriendship(user._id.toString(), targetUserId);
  }

  // ==================== BLOCK USER ENDPOINTS ====================

  // Block một user
  @Post('/block')
  blockUser(@Body() blockUserDto: BlockUserDto) {
    return this.relationshipService.blockUser(
      blockUserDto.userId,
      blockUserDto.blockedUserId,
      blockUserDto.blockType || 'MESSAGE_ONLY'
    );
  }

  // Bỏ chặn user
  @Patch('/unblock')
  unblockUser(@Body() unblockUserDto: UnblockUserDto) {
    return this.relationshipService.unblockUser(
      unblockUserDto.userId,
      unblockUserDto.unblockedUserId
    );
  }

  // Lấy danh sách users mà mình đã block
  @Get('/blocked-users')
  getBlockedUsers(@UserInfo() user: any) {
    return this.relationshipService.getBlockedUsers(user._id);
  }

  // Kiểm tra xem có bị block bởi user nào đó không
  @Get('/check-blocked/:targetUserId')
  checkBlocked(@UserInfo() user: any, @Param('targetUserId') targetUserId: string) {
    return this.relationshipService.checkBlocked(user._id, targetUserId);
  }
}

import {
  Controller, Get, Put, Post, Delete, Param, Query, Body,
} from '@nestjs/common';
import { NotificationService } from './notification.service';
import { UserInfo } from '../../decorators/customize';

@Controller('notification')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  /** Lấy danh sách thông báo (phân trang + filter) */
  @Get()
  findAll(
    @UserInfo() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    return this.notificationService.findAll(
      user._id.toString(),
      page ? +page : 1,
      limit ? +limit : 20,
      status,
      type,
    );
  }

  /** Đếm thông báo chưa đọc */
  @Get('unread-count')
  async getUnreadCount(@UserInfo() user: any) {
    const unreadCount = await this.notificationService.getUnreadCount(user._id.toString());
    return { unreadCount };
  }

  /** Đánh dấu một thông báo đã đọc */
  @Put(':id/read')
  markAsRead(@Param('id') id: string, @UserInfo() user: any) {
    return this.notificationService.markAsRead(id, user._id.toString());
  }

  /** Đánh dấu tất cả đã đọc */
  @Put('read-all')
  async markAllAsRead(@UserInfo() user: any) {
    await this.notificationService.markAllAsRead(user._id.toString());
    return { success: true };
  }

  /** Xóa thông báo */
  @Delete(':id')
  async deleteNotification(@Param('id') id: string, @UserInfo() user: any) {
    await this.notificationService.deleteNotification(id, user._id.toString());
    return { success: true };
  }

  /** Phản hồi lời mời nhóm */
  @Post('group-invitation/respond')
  respondToGroupInvitation(
    @Body() body: { notificationId: string; action: 'ACCEPT' | 'REJECT' },
    @UserInfo() user: any,
  ) {
    return this.notificationService.respondToGroupInvitation(
      body.notificationId,
      user._id.toString(),
      body.action,
    );
  }
}

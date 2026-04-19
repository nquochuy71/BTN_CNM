import {
  Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, Req,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminService } from './admin.service';
import { AdminGuard } from './guards/admin.guard';
import { UserInfo } from '../../decorators/customize';
import {
  WarnUserDto, BlockUserDto, DeleteUserDto, RestrictUserDto,
  HidePostDto, ToggleInteractionsDto,
} from './dto/admin-action.dto';
import { ResolveReportDto, RejectReportDto } from '../report/dto/resolve-report.dto';
import { AdminLogService } from '../admin-log/admin-log.service';
import { AdminAction, AdminLogTargetType } from '../admin-log/entities/admin-log.entity';
import { ReportStatus, ReportTargetType, ReportPriority } from '../report/entities/report.entity';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly adminLogService: AdminLogService,
  ) {}

  private getIp(req: Request): string {
    return (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '';
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard/stats')
  getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('dashboard/charts')
  getChartData(
    @Query('type') type: 'users' | 'posts' = 'users',
    @Query('period') period: 'week' | 'month' = 'week',
  ) {
    return this.adminService.getChartData(type, period);
  }

  // ==================== USER MANAGEMENT ====================

  @Get('users')
  getUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('isBlocked') isBlocked?: string,
    @Query('isDeleted') isDeleted?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getUsers({
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
      search,
      role,
      isBlocked: isBlocked !== undefined ? isBlocked === 'true' : undefined,
      isDeleted: isDeleted === 'true',
      status,
    });
  }

  @Get('users/:id')
  getUserDetail(@Param('id') id: string) {
    return this.adminService.getUserDetail(id);
  }

  @Post('users/:id/warn')
  warnUser(
    @Param('id') id: string,
    @Body() dto: WarnUserDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.warnUser(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Post('users/:id/block')
  blockUser(
    @Param('id') id: string,
    @Body() dto: BlockUserDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.blockUser(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Post('users/:id/unblock')
  unblockUser(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.unblockUser(admin._id.toString(), id, reason, this.getIp(req));
  }

  @Delete('users/:id')
  deleteUser(
    @Param('id') id: string,
    @Body() dto: DeleteUserDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.deleteUser(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Post('users/:id/restrict')
  restrictUser(
    @Param('id') id: string,
    @Body() dto: RestrictUserDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.restrictUser(admin._id.toString(), id, dto, this.getIp(req));
  }

  // ==================== POST MANAGEMENT ====================

  @Get('posts')
  getPosts(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('userId') userId?: string,
    @Query('privacy') privacy?: string,
    @Query('isActive') isActive?: string,
    @Query('isDeleted') isDeleted?: string,
    @Query('type') type?: string,
  ) {
    return this.adminService.getPosts({
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
      search,
      userId,
      privacy,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      isDeleted: isDeleted === 'true',
      type,
    });
  }

  @Get('posts/:id')
  getPostDetail(@Param('id') id: string) {
    return this.adminService.getPostDetail(id);
  }

  @Patch('posts/:id/hide')
  hidePost(
    @Param('id') id: string,
    @Body() dto: HidePostDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.hidePost(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Patch('posts/:id/restore')
  restorePost(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.restorePost(admin._id.toString(), id, reason, this.getIp(req));
  }

  @Delete('posts/:id')
  deletePost(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.deletePost(admin._id.toString(), id, reason, this.getIp(req));
  }

  @Patch('posts/:id/interactions')
  togglePostInteractions(
    @Param('id') id: string,
    @Body() dto: ToggleInteractionsDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.togglePostInteractions(admin._id.toString(), id, dto, this.getIp(req));
  }

  // ==================== COMMENT MANAGEMENT ====================

  @Get('comments')
  getComments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('postId') postId?: string,
    @Query('userId') userId?: string,
    @Query('search') search?: string,
  ) {
    return this.adminService.getComments({
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
      postId,
      userId,
      search,
    });
  }

  @Delete('comments/:id')
  deleteComment(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.deleteComment(admin._id.toString(), id, reason, this.getIp(req));
  }

  @Delete('comments/bulk')
  bulkDeleteComments(
    @Body('commentIds') commentIds: string[],
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.bulkDeleteComments(admin._id.toString(), commentIds, reason, this.getIp(req));
  }

  // ==================== REPORT MANAGEMENT ====================

  @Get('reports')
  getReports(
    @Query('status') status?: ReportStatus,
    @Query('targetType') targetType?: ReportTargetType,
    @Query('priority') priority?: ReportPriority,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getReports({
      status,
      targetType,
      priority,
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
    });
  }

  @Get('reports/status-counts')
  getReportStatusCounts() {
    return this.adminService.getReportStatusCounts();
  }

  @Get('reports/:id')
  getReportDetail(@Param('id') id: string) {
    return this.adminService.getReportDetail(id);
  }

  @Patch('reports/:id/review')
  reviewReport(@Param('id') id: string, @UserInfo() admin: any) {
    return this.adminService.reviewReport(admin._id.toString(), id);
  }

  @Post('reports/:id/resolve')
  resolveReport(
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.resolveReport(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Post('reports/:id/reject')
  rejectReport(
    @Param('id') id: string,
    @Body() dto: RejectReportDto,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.rejectReport(admin._id.toString(), id, dto, this.getIp(req));
  }

  @Post('reports/:id/escalate')
  escalateReport(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @UserInfo() admin: any,
    @Req() req: Request,
  ) {
    return this.adminService.escalateReport(admin._id.toString(), id, reason, this.getIp(req));
  }

  // ==================== LOGS ====================

  @Get('logs')
  getLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('adminId') adminId?: string,
    @Query('action') action?: AdminAction,
    @Query('targetType') targetType?: AdminLogTargetType,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.adminLogService.findAll({
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
      adminId,
      action,
      targetType,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });
  }
}

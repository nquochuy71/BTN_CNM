import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Put } from '@nestjs/common';
import { AccountService } from './account.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { UserInfo } from '../../decorators/customize';

@Controller('account')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Post()
  create(@Body() createAccountDto: CreateAccountDto) {
    return this.accountService.create(createAccountDto);
  }

  @Get()
  findAll(
    @UserInfo() user: any,
    @Query('page') page: number,
    @Query('search') search?: string,
    @Query('size') size?: number
  ) {
    return this.accountService.findAll(user, +page, search, size ? +size : undefined);
  }

  // Get own profile
  @Get('profile')
  getOwnProfile(@UserInfo() userInfo: any) {
    return this.accountService.getProfile(userInfo._id);
  }

  // Update own profile
  @Put('profile')
  updateProfile(@UserInfo() userInfo: any, @Body() updateAccountDto: UpdateAccountDto) {
    return this.accountService.updateProfile(userInfo._id, updateAccountDto);
  }

  // Get profile by username (for viewing other users)
  @Get('profile/:username')
  getProfileByUsername(@UserInfo() userInfo: any, @Param('username') username: string) {
    return this.accountService.getProfileByUsername(username, userInfo?._id);
  }

  @Post('fcm-token')
  async saveFcmToken(@UserInfo() user: any, @Body('token') token: string) {
    return this.accountService.saveFcmToken(user._id, token);
  }

  // ==================== SETTINGS ====================

  // Get user settings
  @Get('settings')
  getSettings(@UserInfo() user: any) {
    return this.accountService.getSettings(user._id);
  }

  // Toggle activity status
  @Patch('settings/activity-status')
  toggleActivityStatus(@UserInfo() user: any, @Body('show') show: boolean) {
    return this.accountService.toggleActivityStatus(user._id, show);
  }

  // Self-block account for 30 days
  @Post('settings/self-block')
  selfBlockAccount(@UserInfo() user: any) {
    return this.accountService.selfBlockAccount(user._id);
  }

  // Unblock self (cancel self-block)
  @Delete('settings/self-block')
  unblockSelfAccount(@UserInfo() user: any) {
    return this.accountService.unblockSelfAccount(user._id);
  }

  // Toggle profile block (hide profile from others)
  @Patch('settings/profile-block')
  toggleProfileBlock(@UserInfo() user: any, @Body('block') block: boolean) {
    return this.accountService.toggleProfileBlock(user._id, block);
  }

  @Get('search')
  async search(@Query('q') query: string, @Query('limit') limit: string): Promise<any[]> {
    if (!query) {
      return [];
    }
    return this.accountService.searchByKeyword(query, limit ? parseInt(limit, 10) : 20);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @UserInfo() userInfo: any) {
    return this.accountService.findOne(id, userInfo?._id);
  }
}

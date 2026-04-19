import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards } from '@nestjs/common';
import { ThemeService } from './theme.service';
import { CreateThemeDto } from './dto/create-theme.dto';
import { UpdateThemeDto } from './dto/update-theme.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('theme')
export class ThemeController {
  constructor(private readonly themeService: ThemeService) {}

  @Post()
  create(@Body() createThemeDto: CreateThemeDto, @Req() req) {
    const userId = req.user._id;
    const role = req.user.role;
    // User cannot force a theme to be global
    if (role !== 'ADMIN') {
      createThemeDto.isGlobal = false;
    }
    return this.themeService.create(createThemeDto, userId);
  }

  @Get('global')
  findAllGlobal() {
    return this.themeService.findAllGlobal();
  }

  @Get('my-themes')
  findMyThemes(@Req() req) {
    return this.themeService.findMyThemes(req.user._id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.themeService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateThemeDto: UpdateThemeDto, @Req() req) {
    // Admin only edit access (simplified logic)
    if (req.user.role !== 'ADMIN') {
      throw new Error('Forbidden');
    }
    return this.themeService.update(id, updateThemeDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req) {
    return this.themeService.remove(id, req.user._id, req.user.role);
  }
}


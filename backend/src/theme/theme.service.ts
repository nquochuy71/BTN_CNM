import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateThemeDto } from './dto/create-theme.dto';
import { UpdateThemeDto } from './dto/update-theme.dto';
import { Theme, ThemeDocument } from './entities/theme.entity';

@Injectable()
export class ThemeService {
  constructor(
    @InjectModel(Theme.name) private themeModel: Model<ThemeDocument>,
  ) {}

  async create(createThemeDto: CreateThemeDto, creatorId?: string) {
    const newTheme = new this.themeModel({
      ...createThemeDto,
      creator: creatorId || null,
    });
    return await newTheme.save();
  }

  async findAllGlobal() {
    return await this.themeModel.find({ isGlobal: true }).exec();
  }

  async findMyThemes(userId: string) {
    return await this.themeModel.find({
      $or: [{ isGlobal: true }, { creator: userId }],
    }).exec();
  }

  async findOne(id: string) {
    const theme = await this.themeModel.findById(id).exec();
    if (!theme) {
      throw new NotFoundException(`Theme #${id} not found`);
    }
    return theme;
  }

  async update(id: string, updateThemeDto: UpdateThemeDto) {
    const updatedTheme = await this.themeModel.findByIdAndUpdate(
      id,
      updateThemeDto,
      { new: true }
    ).exec();
    if (!updatedTheme) {
      throw new NotFoundException(`Theme #${id} not found`);
    }
    return updatedTheme;
  }

  async remove(id: string, userId?: string, userRole?: string) {
    const theme = await this.themeModel.findById(id).exec();
    if (!theme) {
      throw new NotFoundException(`Theme #${id} not found`);
    }

    if (userRole !== 'ADMIN' && String(theme.creator) !== String(userId)) {
      throw new Error('Forbidden: You can only delete your own themes');
    }

    return await this.themeModel.findByIdAndDelete(id).exec();
  }
}

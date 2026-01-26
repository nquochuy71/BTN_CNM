import { IsNotEmpty, IsString } from 'class-validator';

export class ChangeThemeDto {
  @IsString()
  @IsNotEmpty()
  conversationId: string;

  @IsString()
  @IsNotEmpty()
  themeId: string;
}

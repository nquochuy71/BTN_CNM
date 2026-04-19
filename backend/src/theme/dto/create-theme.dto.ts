import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateThemeDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  icon: string;

  @IsString()
  @IsNotEmpty()
  background: string;



  @IsBoolean()
  @IsOptional()
  isGlobal?: boolean;
}

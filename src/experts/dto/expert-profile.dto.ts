import { IsString, IsOptional, IsNumber, IsBoolean } from 'class-validator';

export class CreateExpertProfileDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  bio?: string;

  @IsString()
  timezone: string;

  @IsNumber()
  @IsOptional()
  hourlyRate?: number;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @IsBoolean()
  @IsOptional()
  transparentMode?: boolean;
}

export class UpdateExpertProfileDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  bio?: string;

  @IsString()
  @IsOptional()
  timezone?: string;

  @IsNumber()
  @IsOptional()
  hourlyRate?: number;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @IsBoolean()
  @IsOptional()
  transparentMode?: boolean;
}
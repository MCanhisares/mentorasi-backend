import { IsString, IsNumber, IsArray, IsOptional } from 'class-validator';

export class CreateAvailabilityDto {
  @IsNumber()
  dayOfWeek: number;

  @IsString()
  startTime: string;

  @IsString()
  endTime: string;
}

export class CreateMultipleAvailabilitiesDto {
  @IsArray()
  availabilities: CreateAvailabilityDto[];
}

export class UpdateAvailabilityDto {
  @IsNumber()
  @IsOptional()
  dayOfWeek?: number;

  @IsString()
  @IsOptional()
  startTime?: string;

  @IsString()
  @IsOptional()
  endTime?: string;
}
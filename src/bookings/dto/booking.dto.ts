import { IsString, IsISO8601, IsOptional, IsEmail } from 'class-validator';

export class CreateBookingDto {
  @IsString()
  @IsOptional()
  expertId?: string; // Optional - system will auto-assign if not provided

  @IsISO8601()
  startTime: string;

  @IsISO8601()
  endTime: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsEmail()
  guestEmail: string; // Email to send calendar invite to

  @IsString()
  @IsOptional()
  guestName?: string; // Optional name for the guest
}

export class UpdateBookingDto {
  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  meetLink?: string;
}

export class UpdateBookingStatusDto {
  @IsString()
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
}
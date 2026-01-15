import { Controller, Get, Post, Put, Body, Param, UseGuards, Request } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateBookingDto, UpdateBookingStatusDto } from './dto/booking.dto';

@Controller('bookings')
export class BookingsController {
  constructor(private bookingsService: BookingsService) {}

  // Public endpoint - no authentication required
  @Post()
  async createBooking(@Body() createBookingDto: CreateBookingDto) {
    return this.bookingsService.createGuestBooking(createBookingDto);
  }

  @Get('my')
  @UseGuards(JwtAuthGuard)
  async getMyBookings(@Request() req) {
    return this.bookingsService.getMyBookings(req.user.id, req.user.role);
  }

  @Put(':id/status')
  @UseGuards(JwtAuthGuard)
  async updateBookingStatus(
    @Param('id') id: string,
    @Request() req,
    @Body() updateBookingStatusDto: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateBookingStatus(id, req.user.id, req.user.role, updateBookingStatusDto);
  }
}
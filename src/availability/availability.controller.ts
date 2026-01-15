import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Request, NotFoundException } from '@nestjs/common';
import { AvailabilityService } from './availability.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateAvailabilityDto, CreateMultipleAvailabilitiesDto, UpdateAvailabilityDto } from './dto/availability.dto';
import { PrismaService } from '../prisma/prisma.service';

@Controller('availability')
export class AvailabilityController {
  constructor(
    private availabilityService: AvailabilityService,
    private prisma: PrismaService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async createAvailability(@Request() req, @Body() createAvailabilityDto: CreateAvailabilityDto) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { userId: req.user.id },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.availabilityService.createAvailability(expertProfile.id, createAvailabilityDto);
  }

  @Post('bulk')
  @UseGuards(JwtAuthGuard)
  async createMultipleAvailabilities(@Request() req, @Body() createMultipleAvailabilitiesDto: CreateMultipleAvailabilitiesDto) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { userId: req.user.id },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.availabilityService.createMultipleAvailabilities(expertProfile.id, createMultipleAvailabilitiesDto);
  }

  @Get('my')
  @UseGuards(JwtAuthGuard)
  async getMyAvailabilities(@Request() req) {
    return this.availabilityService.getAvailabilitiesByUser(req.user.id);
  }

  @Get('expert/:expertId')
  async getExpertAvailabilities(@Param('expertId') expertId: string) {
    return this.availabilityService.getAvailabilitiesByExpert(expertId);
  }

  @Get('expert/:expertId/slots')
  async getAvailableTimeSlots(
    @Param('expertId') expertId: string,
    @Query('date') date: string,
  ) {
    return this.availabilityService.getAvailableTimeSlots(expertId, date);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async updateAvailability(
    @Param('id') id: string,
    @Request() req,
    @Body() updateAvailabilityDto: UpdateAvailabilityDto,
  ) {
    return this.availabilityService.updateAvailability(id, req.user.id, updateAvailabilityDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteAvailability(@Param('id') id: string, @Request() req) {
    return this.availabilityService.deleteAvailability(id, req.user.id);
  }
}
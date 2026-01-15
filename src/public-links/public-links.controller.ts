import { Controller, Get, Post, UseGuards, Request, Param, Body, Query } from '@nestjs/common';
import { PublicLinksService } from './public-links.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('public-links')
export class PublicLinksController {
  constructor(private publicLinksService: PublicLinksService) {}

  // Get the single global public link
  @Get('generate')
  @UseGuards(JwtAuthGuard)
  async generatePublicLink() {
    return this.publicLinksService.getGlobalPublicLink();
  }

  // Get aggregate availability from all experts
  @Get('availability')
  async getAggregateAvailability() {
    return this.publicLinksService.getAggregateAvailability();
  }

  // Get available time slots for a specific date (aggregate)
  @Get('slots')
  async getAggregateTimeSlots(@Query('date') date: string) {
    return this.publicLinksService.getAggregateTimeSlots(date);
  }

  // Find an available expert for a time slot (used during booking)
  @Get('find-expert')
  async findAvailableExpert(
    @Query('date') date: string,
    @Query('startTime') startTime: string,
    @Query('endTime') endTime: string,
  ) {
    const expertId = await this.publicLinksService.findAvailableExpertForSlot(date, startTime, endTime);
    return { expertId };
  }

  // Legacy endpoint for backward compatibility
  @Get('book/:publicLinkId')
  async getExpertByPublicLinkId(@Param('publicLinkId') publicLinkId: string) {
    return this.publicLinksService.getExpertByPublicLinkId(publicLinkId);
  }

  @Post('transparent-mode')
  @UseGuards(JwtAuthGuard)
  async toggleTransparentMode(@Request() req, @Body() body: { enabled: boolean }) {
    return this.publicLinksService.toggleTransparentMode(req.user.id, body.enabled);
  }
}
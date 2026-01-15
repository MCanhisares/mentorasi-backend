import { Controller, Get, Post, Query, Res, UseGuards, Request } from '@nestjs/common';
import type { Response } from 'express';
import { GoogleCalendarService } from './google-calendar.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ConfigService } from '@nestjs/config';

@Controller('google-calendar')
export class GoogleCalendarController {
  constructor(
    private googleCalendarService: GoogleCalendarService,
    private configService: ConfigService,
  ) {}

  @Get('auth-url')
  @UseGuards(JwtAuthGuard)
  getAuthUrl(@Request() req) {
    const authUrl = this.googleCalendarService.getAuthUrl(req.user.id);
    return { authUrl };
  }

  @Get('callback')
  async handleCallback(
    @Query('code') code: string,
    @Query('state') userId: string,
    @Res() res: Response,
  ) {
    try {
      await this.googleCalendarService.handleCallback(code, userId);
      const frontendUrl = this.configService.get('FRONTEND_URL') || 'http://localhost:3000';
      res.redirect(`${frontendUrl}/expert-profile?calendar=connected`);
    } catch (error) {
      const frontendUrl = this.configService.get('FRONTEND_URL') || 'http://localhost:3000';
      res.redirect(`${frontendUrl}/expert-profile?calendar=error`);
    }
  }

  @Post('disconnect')
  @UseGuards(JwtAuthGuard)
  async disconnectCalendar(@Request() req) {
    return this.googleCalendarService.disconnectCalendar(req.user.id);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  async getCalendarStatus(@Request() req) {
    return this.googleCalendarService.getCalendarStatus(req.user.id);
  }
}

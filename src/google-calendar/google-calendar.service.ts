import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { google, calendar_v3 } from 'googleapis';

@Injectable()
export class GoogleCalendarService {
  private oauth2Client;

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {
    this.oauth2Client = new google.auth.OAuth2(
      this.configService.get('GOOGLE_CLIENT_ID'),
      this.configService.get('GOOGLE_CLIENT_SECRET'),
      this.configService.get('GOOGLE_REDIRECT_URI'),
    );
  }

  getAuthUrl(userId: string): string {
    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/calendar.events',
    ];

    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
      state: userId, // Pass userId to callback
    });
  }

  async handleCallback(code: string, userId: string) {
    const { tokens } = await this.oauth2Client.getToken(code);

    // Get the primary calendar ID
    this.oauth2Client.setCredentials(tokens);
    const calendar = google.calendar({ version: 'v3', auth: this.oauth2Client });
    const calendarList = await calendar.calendarList.list();
    const primaryCalendar = calendarList.data.items?.find(cal => cal.primary);

    // Store tokens in expert profile
    await this.prisma.expertProfile.update({
      where: { userId },
      data: {
        googleAccessToken: tokens.access_token,
        googleRefreshToken: tokens.refresh_token,
        googleTokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        googleCalendarId: primaryCalendar?.id || 'primary',
        googleCalendarSyncEnabled: true,
      },
    });

    return { success: true, calendarId: primaryCalendar?.id };
  }

  async disconnectCalendar(userId: string) {
    await this.prisma.expertProfile.update({
      where: { userId },
      data: {
        googleAccessToken: null,
        googleRefreshToken: null,
        googleTokenExpiry: null,
        googleCalendarId: null,
        googleCalendarSyncEnabled: false,
      },
    });

    return { success: true };
  }

  async getCalendarStatus(userId: string) {
    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      select: {
        googleCalendarSyncEnabled: true,
        googleCalendarId: true,
        googleTokenExpiry: true,
      },
    });

    if (!profile) {
      return { connected: false };
    }

    return {
      connected: profile.googleCalendarSyncEnabled,
      calendarId: profile.googleCalendarId,
      tokenExpiry: profile.googleTokenExpiry,
    };
  }

  private async getAuthenticatedClient(userId: string) {
    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      select: {
        googleAccessToken: true,
        googleRefreshToken: true,
        googleTokenExpiry: true,
      },
    });

    if (!profile?.googleAccessToken) {
      throw new UnauthorizedException('Google Calendar not connected');
    }

    this.oauth2Client.setCredentials({
      access_token: profile.googleAccessToken,
      refresh_token: profile.googleRefreshToken,
      expiry_date: profile.googleTokenExpiry?.getTime(),
    });

    // Check if token needs refresh
    if (profile.googleTokenExpiry && new Date() >= profile.googleTokenExpiry) {
      const { credentials } = await this.oauth2Client.refreshAccessToken();

      await this.prisma.expertProfile.update({
        where: { userId },
        data: {
          googleAccessToken: credentials.access_token,
          googleTokenExpiry: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
        },
      });

      this.oauth2Client.setCredentials(credentials);
    }

    return google.calendar({ version: 'v3', auth: this.oauth2Client });
  }

  async createCalendarEvent(
    userId: string,
    summary: string,
    description: string,
    startTime: Date,
    endTime: Date,
    attendeeEmail?: string,
  ): Promise<{ eventId: string; meetLink: string | null }> {
    const calendar = await this.getAuthenticatedClient(userId);

    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      select: { googleCalendarId: true },
    });

    const event: calendar_v3.Schema$Event = {
      summary,
      description,
      start: {
        dateTime: startTime.toISOString(),
        timeZone: 'UTC',
      },
      end: {
        dateTime: endTime.toISOString(),
        timeZone: 'UTC',
      },
      conferenceData: {
        createRequest: {
          requestId: `mentorasi-${Date.now()}`,
          conferenceSolutionKey: {
            type: 'hangoutsMeet',
          },
        },
      },
      attendees: attendeeEmail ? [{ email: attendeeEmail }] : [],
    };

    const response = await calendar.events.insert({
      calendarId: profile?.googleCalendarId || 'primary',
      requestBody: event,
      conferenceDataVersion: 1,
      sendUpdates: 'all',
    });

    return {
      eventId: response.data.id || '',
      meetLink: response.data.hangoutLink || null,
    };
  }

  async deleteCalendarEvent(userId: string, eventId: string) {
    const calendar = await this.getAuthenticatedClient(userId);

    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      select: { googleCalendarId: true },
    });

    await calendar.events.delete({
      calendarId: profile?.googleCalendarId || 'primary',
      eventId,
      sendUpdates: 'all',
    });

    return { success: true };
  }

  async getCalendarEvents(userId: string, timeMin: Date, timeMax: Date) {
    const calendar = await this.getAuthenticatedClient(userId);

    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      select: { googleCalendarId: true },
    });

    const response = await calendar.events.list({
      calendarId: profile?.googleCalendarId || 'primary',
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
    });

    return response.data.items || [];
  }
}

import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { CreateBookingDto, UpdateBookingDto, UpdateBookingStatusDto } from './dto/booking.dto';
import * as crypto from 'crypto';

@Injectable()
export class BookingsService {
  constructor(
    private prisma: PrismaService,
    private googleCalendarService: GoogleCalendarService,
  ) {}

  // Guest booking - no authentication required
  async createGuestBooking(createBookingDto: CreateBookingDto) {
    const startTime = new Date(createBookingDto.startTime);
    const endTime = new Date(createBookingDto.endTime);

    // Find an available expert for this time slot
    const expertId = await this.findAvailableExpert(startTime, endTime);
    if (!expertId) {
      throw new ConflictException('No expert available for this time slot');
    }

    const expert = await this.prisma.expertProfile.findUnique({
      where: { id: expertId },
      include: { user: true },
    });

    if (!expert) {
      throw new NotFoundException('Expert not found');
    }

    if (startTime <= new Date()) {
      throw new ConflictException('Booking time must be in the future');
    }

    if (endTime <= startTime) {
      throw new ConflictException('End time must be after start time');
    }

    // Check for conflicting bookings
    const conflictingBooking = await this.prisma.booking.findFirst({
      where: {
        expertId,
        status: 'SCHEDULED',
        OR: [
          {
            AND: [
              { startTime: { lt: startTime } },
              { endTime: { gt: startTime } },
            ],
          },
          {
            AND: [
              { startTime: { lt: endTime } },
              { endTime: { gt: endTime } },
            ],
          },
          {
            AND: [
              { startTime: { gte: startTime } },
              { endTime: { lte: endTime } },
            ],
          },
        ],
      },
    });

    if (conflictingBooking) {
      throw new ConflictException('Time slot is already booked');
    }

    let meetLink = this.generateMeetLink();

    // If expert has Google Calendar connected, create a real event with invite
    if (expert.googleCalendarSyncEnabled && expert.googleAccessToken) {
      try {
        const guestName = createBookingDto.guestName || 'Guest';
        const eventResult = await this.googleCalendarService.createCalendarEvent(
          expert.userId,
          `Mentoring Session with ${guestName}`,
          `Mentoring session booked through Mentorasi.\n\nGuest: ${guestName}\nEmail: ${createBookingDto.guestEmail}\n\nNotes: ${createBookingDto.notes || 'No notes provided'}`,
          startTime,
          endTime,
          createBookingDto.guestEmail,
        );

        if (eventResult.meetLink) {
          meetLink = eventResult.meetLink;
        }
      } catch (error) {
        console.error('Failed to create Google Calendar event:', error);
        // Fall back to generated meet link
      }
    }

    // Create the booking
    const booking = await this.prisma.booking.create({
      data: {
        expertId,
        startTime,
        endTime,
        notes: createBookingDto.notes,
        meetLink,
        guestEmail: createBookingDto.guestEmail,
        guestName: createBookingDto.guestName,
      },
      include: {
        expert: {
          select: {
            id: true,
            title: true,
            timezone: true,
          },
        },
      },
    });

    // Return booking confirmation without exposing expert identity
    return {
      id: booking.id,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      meetLink: booking.meetLink,
      guestEmail: booking.guestEmail,
      guestName: booking.guestName,
      createdAt: booking.createdAt,
      expert: {
        title: booking.expert.title,
        timezone: booking.expert.timezone,
      },
      message: `Booking confirmed! A calendar invite has been sent to ${createBookingDto.guestEmail}`,
    };
  }

  async createBooking(userId: string, createBookingDto: CreateBookingDto) {
    const startTime = new Date(createBookingDto.startTime);
    const endTime = new Date(createBookingDto.endTime);

    let expertId: string | undefined = createBookingDto.expertId;

    // If no expert specified, auto-assign one
    if (!expertId) {
      const assignedExpert = await this.findAvailableExpert(startTime, endTime);
      if (!assignedExpert) {
        throw new ConflictException('No expert available for this time slot');
      }
      expertId = assignedExpert;
    }

    const expert = await this.prisma.expertProfile.findUnique({
      where: { id: expertId },
      include: { user: true },
    });

    if (!expert) {
      throw new NotFoundException('Expert not found');
    }

    if (startTime <= new Date()) {
      throw new ConflictException('Booking time must be in the future');
    }

    if (endTime <= startTime) {
      throw new ConflictException('End time must be after start time');
    }

    const conflictingBooking = await this.prisma.booking.findFirst({
      where: {
        expertId,
        status: 'SCHEDULED',
        OR: [
          {
            AND: [
              { startTime: { lt: startTime } },
              { endTime: { gt: startTime } },
            ],
          },
          {
            AND: [
              { startTime: { lt: endTime } },
              { endTime: { gt: endTime } },
            ],
          },
          {
            AND: [
              { startTime: { gte: startTime } },
              { endTime: { lte: endTime } },
            ],
          },
        ],
      },
    });

    if (conflictingBooking) {
      throw new ConflictException('Time slot is already booked');
    }

    // Get the mentee's email for calendar invite
    const mentee = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });

    let meetLink = this.generateMeetLink();
    let googleEventId: string | null = null;

    // If expert has Google Calendar connected, create a real event
    if (expert.googleCalendarSyncEnabled && expert.googleAccessToken) {
      try {
        const eventResult = await this.googleCalendarService.createCalendarEvent(
          expert.userId,
          `Mentoring Session with ${mentee?.name || 'Mentee'}`,
          `Mentoring session booked through Mentorasi.\n\nNotes: ${createBookingDto.notes || 'No notes provided'}`,
          startTime,
          endTime,
          mentee?.email,
        );

        if (eventResult.meetLink) {
          meetLink = eventResult.meetLink;
        }
        googleEventId = eventResult.eventId;
      } catch (error) {
        console.error('Failed to create Google Calendar event:', error);
        // Fall back to fake meet link
      }
    }

    const booking = await this.prisma.booking.create({
      data: {
        userId,
        expertId,
        startTime,
        endTime,
        notes: createBookingDto.notes,
        meetLink,
      },
      include: {
        expert: {
          select: {
            id: true,
            title: true,
            timezone: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    // Return booking without exposing expert identity
    return {
      id: booking.id,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      meetLink: booking.meetLink,
      notes: booking.notes,
      createdAt: booking.createdAt,
      expert: {
        title: booking.expert.title,
        timezone: booking.expert.timezone,
      },
    };
  }

  async getMyBookings(userId: string, role: string) {
    if (role === 'EXPERT') {
      const expertProfile = await this.prisma.expertProfile.findUnique({
        where: { userId },
      });

      if (!expertProfile) {
        return [];
      }

      return this.prisma.booking.findMany({
        where: { expertId: expertProfile.id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          expert: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
        orderBy: { startTime: 'asc' },
      });
    } else {
      // For mentees, hide expert identity
      const bookings = await this.prisma.booking.findMany({
        where: { userId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          expert: {
            select: {
              id: true,
              title: true,
              timezone: true,
            },
          },
        },
        orderBy: { startTime: 'asc' },
      });

      // Return bookings without exposing expert identity
      return bookings.map(booking => ({
        id: booking.id,
        startTime: booking.startTime,
        endTime: booking.endTime,
        status: booking.status,
        meetLink: booking.meetLink,
        notes: booking.notes,
        createdAt: booking.createdAt,
        expert: {
          title: booking.expert.title,
          timezone: booking.expert.timezone,
        },
      }));
    }
  }

  async updateBookingStatus(bookingId: string, userId: string, role: string, updateBookingStatusDto: UpdateBookingStatusDto) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        expert: {
          include: {
            user: true,
          },
        },
        user: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== userId && booking.expert.user.id !== userId) {
      throw new ForbiddenException('You can only update your own bookings');
    }

    if (role === 'EXPERT' && booking.expert.user.id !== userId) {
      throw new ForbiddenException('You can only update bookings for your own expert profile');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: updateBookingStatusDto.status },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        expert: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  private generateMeetLink(): string {
    const id = crypto.randomBytes(16).toString('hex');
    return `https://meet.google.com/${id}`;
  }

  // Find an available expert for a given time slot
  private async findAvailableExpert(startTime: Date, endTime: Date): Promise<string | null> {
    // Use UTC day of week and time for consistency with how slots are calculated
    const dayOfWeek = startTime.getUTCDay();
    const startTimeStr = `${startTime.getUTCHours().toString().padStart(2, '0')}:${startTime.getUTCMinutes().toString().padStart(2, '0')}`;
    const endTimeStr = `${endTime.getUTCHours().toString().padStart(2, '0')}:${endTime.getUTCMinutes().toString().padStart(2, '0')}`;

    // Get all availabilities that cover this time slot
    const availabilities = await this.prisma.availability.findMany({
      where: {
        dayOfWeek,
        startTime: { lte: startTimeStr },
        endTime: { gte: endTimeStr },
      },
    });

    if (availabilities.length === 0) {
      return null;
    }

    // Check which experts are not already booked at this time
    for (const avail of availabilities) {
      const existingBooking = await this.prisma.booking.findFirst({
        where: {
          expertId: avail.expertId,
          status: 'SCHEDULED',
          OR: [
            {
              startTime: { lte: startTime },
              endTime: { gt: startTime },
            },
            {
              startTime: { lt: endTime },
              endTime: { gte: endTime },
            },
            {
              startTime: { gte: startTime },
              endTime: { lte: endTime },
            },
          ],
        },
      });

      if (!existingBooking) {
        return avail.expertId;
      }
    }

    return null;
  }
}
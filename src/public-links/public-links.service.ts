import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PublicLinksService {
  constructor(private prisma: PrismaService) {}

  // Generate the single global public link (same for all users)
  async getGlobalPublicLink() {
    const publicLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/book`;
    return {
      publicLink,
    };
  }

  // Get aggregate availability from ALL experts
  async getAggregateAvailability() {
    // Get all experts with their availabilities
    const experts = await this.prisma.expertProfile.findMany({
      include: {
        availabilities: {
          orderBy: [
            { dayOfWeek: 'asc' },
            { startTime: 'asc' },
          ],
        },
      },
    });

    // Merge all availabilities by day of week and time
    // Create a map of dayOfWeek -> time ranges
    const availabilityMap = new Map<number, Array<{ startTime: string; endTime: string }>>();

    for (const expert of experts) {
      for (const avail of expert.availabilities) {
        if (!availabilityMap.has(avail.dayOfWeek)) {
          availabilityMap.set(avail.dayOfWeek, []);
        }

        const daySlots = availabilityMap.get(avail.dayOfWeek)!;
        // Add this time range (we'll merge overlapping ranges)
        daySlots.push({ startTime: avail.startTime, endTime: avail.endTime });
      }
    }

    // Merge overlapping time ranges for each day
    const mergedAvailabilities: Array<{ dayOfWeek: number; startTime: string; endTime: string }> = [];

    for (const [dayOfWeek, slots] of availabilityMap.entries()) {
      // Sort by start time
      slots.sort((a, b) => a.startTime.localeCompare(b.startTime));

      // Merge overlapping slots
      const merged: Array<{ startTime: string; endTime: string }> = [];
      for (const slot of slots) {
        if (merged.length === 0) {
          merged.push({ ...slot });
        } else {
          const last = merged[merged.length - 1];
          if (slot.startTime <= last.endTime) {
            // Overlapping or adjacent - extend the end time if needed
            if (slot.endTime > last.endTime) {
              last.endTime = slot.endTime;
            }
          } else {
            merged.push({ ...slot });
          }
        }
      }

      for (const slot of merged) {
        mergedAvailabilities.push({
          dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      }
    }

    return {
      availabilities: mergedAvailabilities.sort((a, b) =>
        a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)
      ),
    };
  }

  // Get available time slots for a specific date (aggregate from all experts)
  async getAggregateTimeSlots(date: string) {
    // Parse date as local date (not UTC) to get correct day of week
    const [year, month, day] = date.split('-').map(Number);
    const targetDate = new Date(year, month - 1, day);
    const dayOfWeek = targetDate.getDay();

    // Get all availabilities for this day of week from all experts
    const availabilities = await this.prisma.availability.findMany({
      where: {
        dayOfWeek,
      },
      include: {
        expert: true,
      },
    });

    // Get all bookings for this date (use UTC)
    const existingBookings = await this.prisma.booking.findMany({
      where: {
        startTime: {
          gte: new Date(date + 'T00:00:00.000Z'),
          lt: new Date(date + 'T23:59:59.999Z'),
        },
        status: 'SCHEDULED',
      },
    });

    // Build a map of expert -> booked time ranges
    const expertBookedTimes = new Map<string, Array<{ start: Date; end: Date }>>();
    for (const booking of existingBookings) {
      if (!expertBookedTimes.has(booking.expertId)) {
        expertBookedTimes.set(booking.expertId, []);
      }
      expertBookedTimes.get(booking.expertId)!.push({
        start: booking.startTime,
        end: booking.endTime,
      });
    }

    // Build available time slots - a slot is available if ANY expert is available at that time
    const allTimeSlots = new Set<string>();
    const slotToExperts = new Map<string, string[]>();

    for (const avail of availabilities) {
      const [startHour, startMin] = avail.startTime.split(':').map(Number);
      const [endHour, endMin] = avail.endTime.split(':').map(Number);

      // Generate 1-hour slots
      let currentHour = startHour;
      let currentMin = startMin;

      while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
        const slotStart = `${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`;
        const nextHour = currentMin + 60 >= 60 ? currentHour + 1 : currentHour;
        const nextMin = (currentMin + 60) % 60;
        const slotEnd = `${nextHour.toString().padStart(2, '0')}:${nextMin.toString().padStart(2, '0')}`;

        // Check if this slot ends within the availability window
        if (nextHour < endHour || (nextHour === endHour && nextMin <= endMin)) {
          // Check if this expert is booked at this time
          const expertBooked = expertBookedTimes.get(avail.expertId) || [];
          const slotStartDate = new Date(`${date}T${slotStart}:00.000Z`);
          const slotEndDate = new Date(`${date}T${slotEnd}:00.000Z`);

          const isBooked = expertBooked.some(booking =>
            (slotStartDate >= booking.start && slotStartDate < booking.end) ||
            (slotEndDate > booking.start && slotEndDate <= booking.end)
          );

          if (!isBooked) {
            const slotKey = `${slotStart}-${slotEnd}`;
            allTimeSlots.add(slotKey);
            if (!slotToExperts.has(slotKey)) {
              slotToExperts.set(slotKey, []);
            }
            slotToExperts.get(slotKey)!.push(avail.expertId);
          }
        }

        currentHour = nextHour;
        currentMin = nextMin;
      }
    }

    // Convert to array format
    const slots = Array.from(allTimeSlots).map(slotKey => {
      const [startTime, endTime] = slotKey.split('-');
      return {
        startTime,
        endTime,
        availableExperts: slotToExperts.get(slotKey)!.length, // Just the count, not the IDs
      };
    }).sort((a, b) => a.startTime.localeCompare(b.startTime));

    return {
      date,
      dayOfWeek,
      slots,
    };
  }

  // Find an available expert for a given time slot and create the booking
  async findAvailableExpertForSlot(date: string, startTime: string, endTime: string): Promise<string | null> {
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Get all availabilities that cover this time slot
    const availabilities = await this.prisma.availability.findMany({
      where: {
        dayOfWeek,
        startTime: { lte: startTime },
        endTime: { gte: endTime },
      },
    });

    if (availabilities.length === 0) {
      return null;
    }

    // Check which experts are not already booked at this time
    const slotStartDate = new Date(`${date}T${startTime}:00`);
    const slotEndDate = new Date(`${date}T${endTime}:00`);

    for (const avail of availabilities) {
      const existingBooking = await this.prisma.booking.findFirst({
        where: {
          expertId: avail.expertId,
          status: 'SCHEDULED',
          OR: [
            {
              startTime: { lte: slotStartDate },
              endTime: { gt: slotStartDate },
            },
            {
              startTime: { lt: slotEndDate },
              endTime: { gte: slotEndDate },
            },
            {
              startTime: { gte: slotStartDate },
              endTime: { lte: slotEndDate },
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

  // Legacy methods (kept for backward compatibility)
  async generatePublicLink(userId: string) {
    // Now just return the global public link
    return this.getGlobalPublicLink();
  }

  async getExpertByPublicLinkId(publicLinkId: string) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { publicLinkId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        availabilities: {
          orderBy: [
            { dayOfWeek: 'asc' },
            { startTime: 'asc' },
          ],
        },
      },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert not found');
    }

    return {
      id: expertProfile.id,
      title: expertProfile.title,
      timezone: expertProfile.timezone,
      hourlyRate: expertProfile.hourlyRate,
      transparentMode: true,
      availabilities: expertProfile.availabilities,
      user: {
        name: 'Anonymous Expert',
      },
    };
  }

  async toggleTransparentMode(userId: string, enabled: boolean) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { userId },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.prisma.expertProfile.update({
      where: { userId },
      data: { transparentMode: enabled },
    });
  }
}
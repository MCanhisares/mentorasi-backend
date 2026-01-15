import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAvailabilityDto, CreateMultipleAvailabilitiesDto, UpdateAvailabilityDto } from './dto/availability.dto';

@Injectable()
export class AvailabilityService {
  constructor(private prisma: PrismaService) {}

  async createAvailability(expertId: string, createAvailabilityDto: CreateAvailabilityDto) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { id: expertId },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.prisma.availability.create({
      data: {
        expertId,
        ...createAvailabilityDto,
      },
    });
  }

  async createMultipleAvailabilities(expertId: string, createMultipleAvailabilitiesDto: CreateMultipleAvailabilitiesDto) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { id: expertId },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    await this.prisma.availability.deleteMany({
      where: { expertId },
    });

    const availabilities = createMultipleAvailabilitiesDto.availabilities.map(avail => ({
      expertId,
      ...avail,
    }));

    return this.prisma.availability.createMany({
      data: availabilities,
    });
  }

  async getAvailabilitiesByExpert(expertId: string) {
    return this.prisma.availability.findMany({
      where: { expertId },
      orderBy: [
        { dayOfWeek: 'asc' },
        { startTime: 'asc' },
      ],
    });
  }

  async getAvailabilitiesByUser(userId: string) {
    const expertProfile = await this.prisma.expertProfile.findUnique({
      where: { userId },
    });

    if (!expertProfile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.getAvailabilitiesByExpert(expertProfile.id);
  }

  async updateAvailability(id: string, userId: string, updateAvailabilityDto: UpdateAvailabilityDto) {
    const availability = await this.prisma.availability.findUnique({
      where: { id },
      include: {
        expert: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!availability) {
      throw new NotFoundException('Availability not found');
    }

    if (availability.expert.user.id !== userId) {
      throw new ForbiddenException('You can only update your own availabilities');
    }

    return this.prisma.availability.update({
      where: { id },
      data: updateAvailabilityDto,
    });
  }

  async deleteAvailability(id: string, userId: string) {
    const availability = await this.prisma.availability.findUnique({
      where: { id },
      include: {
        expert: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!availability) {
      throw new NotFoundException('Availability not found');
    }

    if (availability.expert.user.id !== userId) {
      throw new ForbiddenException('You can only delete your own availabilities');
    }

    return this.prisma.availability.delete({
      where: { id },
    });
  }

  async getAvailableTimeSlots(expertId: string, date: string) {
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    const availabilities = await this.prisma.availability.findMany({
      where: {
        expertId,
        dayOfWeek,
      },
    });

    const existingBookings = await this.prisma.booking.findMany({
      where: {
        expertId,
        startTime: {
          gte: new Date(date),
          lt: new Date(date + 'T23:59:59.999Z'),
        },
        status: 'SCHEDULED',
      },
    });

    const bookedTimeSlots = existingBookings.map(booking => ({
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
    }));

    return {
      availabilities,
      bookedTimeSlots,
    };
  }
}
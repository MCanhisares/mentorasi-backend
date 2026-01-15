import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpertProfileDto, UpdateExpertProfileDto } from './dto/expert-profile.dto';

@Injectable()
export class ExpertsService {
  constructor(private prisma: PrismaService) {}

  async createProfile(userId: string, createExpertProfileDto: CreateExpertProfileDto) {
    const existingProfile = await this.prisma.expertProfile.findUnique({
      where: { userId },
    });

    if (existingProfile) {
      throw new ForbiddenException('Expert profile already exists for this user');
    }

    // Create expert profile and update user role to EXPERT in a transaction
    await this.prisma.$transaction(async (tx) => {
      await tx.expertProfile.create({
        data: {
          userId,
          ...createExpertProfileDto,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: { role: 'EXPERT' },
      });
    });

    // Fetch and return the profile with updated user data
    return this.prisma.expertProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });
  }

  async getProfile(userId: string) {
    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        availabilities: true,
      },
    });

    if (!profile) {
      throw new NotFoundException('Expert profile not found');
    }

    return profile;
  }

  async updateProfile(userId: string, updateExpertProfileDto: UpdateExpertProfileDto) {
    const profile = await this.prisma.expertProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Expert profile not found');
    }

    return this.prisma.expertProfile.update({
      where: { userId },
      data: updateExpertProfileDto,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });
  }

  async getAllExperts() {
    return this.prisma.expertProfile.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });
  }

  async getExpertById(expertId: string) {
    const expert = await this.prisma.expertProfile.findUnique({
      where: { id: expertId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        availabilities: true,
      },
    });

    if (!expert) {
      throw new NotFoundException('Expert not found');
    }

    return expert;
  }
}
import { Controller, Get, Post, Put, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ExpertsService } from './experts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateExpertProfileDto, UpdateExpertProfileDto } from './dto/expert-profile.dto';

@Controller('experts')
export class ExpertsController {
  constructor(private expertsService: ExpertsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('profile')
  async createProfile(@Request() req, @Body() createExpertProfileDto: CreateExpertProfileDto) {
    return this.expertsService.createProfile(req.user.id, createExpertProfileDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Request() req) {
    return this.expertsService.getProfile(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Put('profile')
  async updateProfile(@Request() req, @Body() updateExpertProfileDto: UpdateExpertProfileDto) {
    return this.expertsService.updateProfile(req.user.id, updateExpertProfileDto);
  }

  @Get()
  async getAllExperts() {
    return this.expertsService.getAllExperts();
  }

  @Get(':id')
  async getExpertById(@Param('id') id: string) {
    return this.expertsService.getExpertById(id);
  }
}
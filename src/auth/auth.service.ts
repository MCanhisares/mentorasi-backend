import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (user && await bcrypt.compare(pass, user.password)) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(user: any) {
    const payload = { email: user.email, sub: user.id, role: user.role };
    return {
      access_token: this.jwtService.sign(payload),
      user,
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });
    return user;
  }

  async register(userData: {
    email: string;
    password: string;
    name: string;
    role?: string;
  }) {
    console.log('Registering user:', userData.email);
    const hashedPassword = await bcrypt.hash(userData.password, 10);
    console.log('Password hashed');
    
    try {
      const user = await this.prisma.user.create({
        data: {
          email: userData.email,
          password: hashedPassword,
          name: userData.name,
          role: (userData.role as any) || 'USER',
        },
      });
      console.log('User created:', user.id);

      const { password, ...result } = user;
      return result;
    } catch (error) {
      console.error('Error creating user:', error);
      throw error;
    }
  }
}
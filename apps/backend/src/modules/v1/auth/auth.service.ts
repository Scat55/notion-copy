import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '@libs/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import Redis from 'ioredis';

@Injectable()
export class AuthService {
  private redis: Redis;
  private readonly refreshTtl = 7 * 24 * 60 * 60; // 7 дней

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {
    this.redis = new Redis(this.config.get<string>('REDIS_URL'));
  }

  // ======================================================
  // REGISTER
  // ======================================================

  async register(email: string, password: string) {
    const existing = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      throw new BadRequestException('User already exists');
    }

    const hashedPassword = await argon2.hash(password);

    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
      },
    });

    return this.issueTokens(user.id, user.email);
  }

  // ======================================================
  // LOGIN
  // ======================================================

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await argon2.verify(user.password, password);

    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueTokens(user.id, user.email);
  }

  // ======================================================
  // REFRESH (cookie-based)
  // ======================================================

  async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token missing');
    }

    let payload: any;

    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const storedToken = await this.redis.get(`refresh:${payload.sub}`);

    if (!storedToken || storedToken !== refreshToken) {
      throw new UnauthorizedException('Refresh token revoked');
    }

    // 🔁 РОТАЦИЯ
    return this.issueTokens(payload.sub, payload.email);
  }

  // ======================================================
  // LOGOUT
  // ======================================================

  async logout(refreshToken: string) {
    if (!refreshToken) {
      return { success: true };
    }

    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      });

      await this.redis.del(`refresh:${payload.sub}`);
    } catch {
      // игнорируем ошибку — logout должен быть идемпотентным
    }

    return { success: true };
  }

  // ======================================================
  // TOKEN GENERATION
  // ======================================================

  private async issueTokens(userId: string, email: string) {
    const payload = {
      sub: userId,
      email,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      expiresIn: '15m',
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      expiresIn: '7d',
    });

    await this.redis.set(
      `refresh:${userId}`,
      refreshToken,
      'EX',
      this.refreshTtl,
    );

    return {
      accessToken,
      refreshToken,
    };
  }
}

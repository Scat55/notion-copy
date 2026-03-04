import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), // токен из Authorization: Bearer <token>
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'), // секрет
    });
  }

  async validate(payload: any) {
    // payload — это то, что мы подписали в AuthService.generateTokens
    // Обычно: { sub: userId, email }
    return { userId: payload.sub, email: payload.email };
    // Это добавляется в request.user
  }
}

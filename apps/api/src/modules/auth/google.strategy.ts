import { ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-google-oauth20';
import { AppException } from '../../common/app-exception';
import { env } from '../../common/env';

export interface GoogleProfile {
  googleId: string;
  email: string;
  fullName: string;
}

/** Registered only when GOOGLE_CLIENT_ID is configured (see AuthModule). */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor() {
    super({
      clientID: env.google.clientId!,
      clientSecret: env.google.clientSecret!,
      callbackURL: env.google.callbackUrl,
      scope: ['email', 'profile'],
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile): GoogleProfile {
    const email = profile.emails?.[0]?.value;
    if (!email) throw new AppException('UNAUTHORIZED', 'Google account has no email', HttpStatus.UNAUTHORIZED);
    return { googleId: profile.id, email: email.toLowerCase(), fullName: profile.displayName };
  }
}

@Injectable()
export class GoogleOAuthGuard extends AuthGuard('google') {
  canActivate(ctx: ExecutionContext) {
    if (!env.google.clientId || !env.google.clientSecret) {
      throw new AppException('OAUTH_NOT_CONFIGURED', 'Google sign-in is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    }
    return super.canActivate(ctx);
  }
}

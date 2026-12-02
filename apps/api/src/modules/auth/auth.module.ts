import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { env } from '../../common/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleStrategy } from './google.strategy';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

@Module({
  imports: [PassportModule.register({ session: false })],
  controllers: [AuthController],
  providers: [AuthService, TokenService, OtpService, ...(env.google.clientId && env.google.clientSecret ? [GoogleStrategy] : [])],
  exports: [AuthService],
})
export class AuthModule {}

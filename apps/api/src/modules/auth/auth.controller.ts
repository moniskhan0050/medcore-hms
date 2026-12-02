import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AppException } from '../../common/app-exception';
import { CurrentUser, Public, type AppRequest, type AuthContext } from '../../common/decorators';
import { env } from '../../common/env';
import { safeEqual } from '../../common/jwt-auth.guard';
import { WithMessage } from '../../common/pagination';
import { EmailOnlyDto, LoginDto, RefreshDto, RegisterDto, ResetPasswordDto, VerifyEmailDto, VerifyPhoneDto } from './auth.dto';
import { AuthService } from './auth.service';
import { clearAuthCookies, setAuthCookies } from './cookies';
import { GoogleOAuthGuard, type GoogleProfile } from './google.strategy';

function assertCsrf(req: AppRequest) {
  if (!safeEqual(req.headers['x-csrf-token'] as string | undefined, req.cookies?.csrf as string | undefined)) {
    throw new AppException('CSRF_TOKEN_INVALID', 'Missing or invalid CSRF token', HttpStatus.FORBIDDEN);
  }
}

@ApiTags('Auth')
@Throttle({ default: { limit: env.throttle.authLimit, ttl: env.throttle.authTtlMs } })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Patient self-registration; emails a 6-digit OTP' })
  async register(@Body() dto: RegisterDto) {
    return new WithMessage(await this.auth.register(dto), 'Account created. Check your email for the verification code.');
  }

  @Public()
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    await this.auth.verifyEmail(dto.email, dto.code);
    return new WithMessage({ verified: true }, 'Email verified. You can now sign in.');
  }

  @Public()
  @Post('resend-otp')
  @HttpCode(200)
  async resendOtp(@Body() dto: EmailOnlyDto) {
    await this.auth.resendEmailOtp(dto.email);
    return new WithMessage(null, 'If the account exists and is unverified, a new code was sent.');
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Issues 15m access JWT + 7d httpOnly refresh cookie' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { tokens, user } = await this.auth.login(dto);
    setAuthCookies(res, tokens);
    return { accessToken: tokens.accessToken, user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotates the refresh token (rt cookie + x-csrf-token, or body.refreshToken)' })
  async refresh(@Req() req: AppRequest, @Body() dto: RefreshDto, @Res({ passthrough: true }) res: Response) {
    const cookieToken = req.cookies?.rt as string | undefined;
    const token = dto.refreshToken ?? cookieToken;
    if (!token) throw new AppException('REFRESH_TOKEN_INVALID', 'Refresh token missing', HttpStatus.UNAUTHORIZED);
    if (!dto.refreshToken) assertCsrf(req);
    try {
      const { tokens, user } = await this.auth.refresh(token);
      setAuthCookies(res, tokens);
      return { accessToken: tokens.accessToken, user };
    } catch (err) {
      clearAuthCookies(res);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: AppRequest, @Body() dto: RefreshDto, @Res({ passthrough: true }) res: Response) {
    if (!dto.refreshToken && req.cookies?.rt) assertCsrf(req);
    await this.auth.logout(dto.refreshToken ?? (req.cookies?.rt as string | undefined));
    clearAuthCookies(res);
    return new WithMessage(null, 'Signed out');
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  async forgotPassword(@Body() dto: EmailOnlyDto) {
    await this.auth.forgotPassword(dto.email);
    return new WithMessage(null, 'If an account exists for that email, a reset link has been sent.');
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto);
    return new WithMessage(null, 'Password updated. Please sign in.');
  }

  @ApiBearerAuth()
  @Post('verify-phone/send')
  @HttpCode(200)
  async sendPhoneOtp(@CurrentUser() user: AuthContext) {
    await this.auth.sendPhoneOtp(user.id);
    return new WithMessage(null, 'Verification code sent by SMS');
  }

  @ApiBearerAuth()
  @Post('verify-phone')
  @HttpCode(200)
  async verifyPhone(@CurrentUser() user: AuthContext, @Body() dto: VerifyPhoneDto) {
    await this.auth.verifyPhone(user.id, dto.code);
    return new WithMessage({ verified: true }, 'Phone verified');
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthContext) {
    return this.auth.me(user.id);
  }

  @Public()
  @Get('google')
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Starts Google OAuth (Passport)' })
  google() {
    return null;
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleOAuthGuard)
  async googleCallback(@Req() req: AppRequest, @Res() res: Response) {
    try {
      const { tokens } = await this.auth.googleLogin(req.user as unknown as GoogleProfile);
      setAuthCookies(res, tokens);
      res.redirect(`${env.webUrl}/auth/callback`);
    } catch {
      res.redirect(`${env.webUrl}/login?error=google_not_linked`);
    }
  }
}

import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { permissionsForRole, type AuthUser } from '@medcore/types';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AppException, notFound } from '../../common/app-exception';
import { env } from '../../common/env';
import { PrismaService } from '../../common/prisma.service';
import { QueueService } from '../../common/queue.service';
import { RedisService } from '../../common/redis.service';
import { emailTemplate } from '../notifications/transports';
import type { LoginDto, RegisterDto, ResetPasswordDto } from './auth.dto';
import type { GoogleProfile } from './google.strategy';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

const RESET_TTL_SEC = 30 * 60;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export const hashPassword = (password: string) => bcrypt.hash(password, env.bcryptRounds);

@Injectable()
export class AuthService implements OnModuleInit {
  /** Compared against when the email is unknown so response time does not reveal account existence. */
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly queue: QueueService,
    private readonly redis: RedisService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await bcrypt.hash(randomUUID(), env.bcryptRounds);
  }

  async register(dto: RegisterDto) {
    const hospital = await this.prisma.hospital.findUnique({ where: { slug: dto.hospitalSlug } });
    if (!hospital || !hospital.isVerified) throw notFound('Hospital');
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new AppException('CONFLICT', 'An account with this email already exists', HttpStatus.CONFLICT);
    }
    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        fullName: dto.fullName,
        passwordHash,
        role: 'PATIENT',
        hospitalId: hospital.id,
        patient: { create: { hospitalId: hospital.id } },
      },
    });
    await this.sendEmailOtp(user.id, user.email);
    return { userId: user.id, email: user.email };
  }

  async resendEmailOtp(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.isEmailVerified && !user.deletedAt) await this.sendEmailOtp(user.id, user.email);
  }

  async verifyEmail(email: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new AppException('INVALID_OTP', 'Invalid or expired verification code');
    await this.otp.verify('email', user.id, code);
    await this.prisma.user.update({ where: { id: user.id }, data: { isEmailVerified: true } });
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? this.dummyHash);
    if (!user || !ok || user.deletedAt) {
      throw new AppException('INVALID_CREDENTIALS', 'Invalid email or password', HttpStatus.UNAUTHORIZED);
    }
    if (!user.isEmailVerified) {
      throw new AppException('EMAIL_NOT_VERIFIED', 'Verify your email before signing in', HttpStatus.FORBIDDEN);
    }
    const tokens = await this.tokens.issue(user, dto.deviceId ?? randomUUID());
    return { tokens, user: await this.me(user.id) };
  }

  async refresh(refreshToken: string) {
    const { userId, deviceId } = await this.tokens.consume(refreshToken);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new AppException('UNAUTHORIZED', 'Account disabled', HttpStatus.UNAUTHORIZED);
    const tokens = await this.tokens.issue(user, deviceId);
    return { tokens, user: await this.me(user.id) };
  }

  logout(refreshToken: string | undefined) {
    return refreshToken ? this.tokens.revoke(refreshToken) : Promise.resolve();
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt) return;
    await this.sendResetLink(user.id, user.email, 'Reset your password');
  }

  /** Also used when staff/patients are created by an admin: they set their own password. */
  async sendResetLink(userId: string, email: string, subject: string) {
    const token = randomBytes(32).toString('base64url');
    await this.queueResetToken(userId, token);
    const url = `${env.webUrl}/reset-password?token=${token}`;
    await this.queue.add('email', {
      to: email,
      subject,
      html: emailTemplate(subject, ['Use the button below to set a new password. The link expires in 30 minutes.'], {
        label: 'Set password',
        url,
      }),
    });
  }

  async resetPassword(dto: ResetPasswordDto) {
    const key = `pwreset:${sha(dto.token)}`;
    const userId = await this.redis.client.getdel(key);
    if (!userId) throw new AppException('INVALID_OTP', 'Reset link is invalid or has expired');
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(dto.password), isEmailVerified: true } });
    await this.tokens.revokeAll(userId);
  }

  async sendPhoneOtp(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.phone) throw new AppException('VALIDATION_ERROR', 'Add a phone number to your profile first');
    const code = await this.otp.issue('phone', userId);
    await this.queue.add('sms', { to: user.phone, body: `Your MedCore verification code is ${code}. It expires in 10 minutes.` });
  }

  async verifyPhone(userId: string, code: string) {
    await this.otp.verify('phone', userId, code);
    await this.prisma.user.update({ where: { id: userId }, data: { isPhoneVerified: true } });
  }

  async googleLogin(profile: GoogleProfile) {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ googleId: profile.googleId }, { email: profile.email }], deletedAt: null },
    });
    if (!user) {
      throw new AppException('FORBIDDEN', 'No MedCore account is linked to this Google email', HttpStatus.FORBIDDEN);
    }
    if (user.googleId && user.googleId !== profile.googleId) {
      throw new AppException('FORBIDDEN', 'This account is linked to a different Google identity', HttpStatus.FORBIDDEN);
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { googleId: profile.googleId, isEmailVerified: true } });
    return { tokens: await this.tokens.issue(user, `google-${randomUUID()}`) };
  }

  async me(userId: string): Promise<AuthUser> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { hospital: { select: { name: true } }, doctor: { select: { id: true } }, patient: { select: { id: true } } },
    });
    if (!u) throw notFound('User');
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      role: u.role,
      hospitalId: u.hospitalId,
      hospitalName: u.hospital?.name ?? null,
      isEmailVerified: u.isEmailVerified,
      isPhoneVerified: u.isPhoneVerified,
      doctorId: u.doctor?.id ?? null,
      patientId: u.patient?.id ?? null,
      permissions: permissionsForRole(u.role),
    };
  }

  private async sendEmailOtp(userId: string, email: string) {
    const code = await this.otp.issue('email', userId);
    await this.queue.add('email', {
      to: email,
      subject: 'Your MedCore verification code',
      html: emailTemplate('Verify your email', [`Your verification code is ${code}.`, 'It expires in 10 minutes.']),
    });
  }

  private queueResetToken(userId: string, token: string) {
    return this.redis.client.set(`pwreset:${sha(token)}`, userId, 'EX', RESET_TTL_SEC);
  }
}

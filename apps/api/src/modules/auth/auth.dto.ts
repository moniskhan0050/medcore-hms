import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
const PASSWORD_MSG = 'Password must be 8-72 characters and contain a letter and a number';

export class RegisterDto {
  @ApiProperty() @Transform(lower) @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) password: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[1-9]\d{7,14}$/, { message: 'Phone must be E.164 format' }) phone?: string;
  @ApiProperty({ description: 'Slug of the hospital the patient registers with' })
  @IsString()
  @Matches(/^[a-z0-9-]{2,60}$/)
  hospitalSlug: string;
}

export class LoginDto {
  @ApiProperty({ example: 'admin@citycare.dev' }) @Transform(lower) @IsEmail() email: string;
  @ApiProperty({ example: 'MedCore@123' }) @IsString() @MaxLength(72) password: string;
  @ApiPropertyOptional({ description: 'Stable per-device id used to key refresh tokens', example: 'swagger-ui-demo' })
  @IsOptional()
  @Matches(/^[\w-]{8,64}$/)
  deviceId?: string;
}

export class RefreshDto {
  @ApiPropertyOptional({ description: 'For non-browser clients; browsers use the httpOnly rt cookie' })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class EmailOnlyDto {
  @ApiProperty() @Transform(lower) @IsEmail() email: string;
}

export class VerifyEmailDto {
  @ApiProperty() @Transform(lower) @IsEmail() email: string;
  @ApiProperty({ example: '123456' }) @IsString() @Length(6, 6) @Matches(/^\d{6}$/) code: string;
}

export class VerifyPhoneDto {
  @ApiProperty({ example: '123456' }) @IsString() @Length(6, 6) @Matches(/^\d{6}$/) code: string;
}

export class ResetPasswordDto {
  @ApiProperty() @IsString() @MinLength(20) @MaxLength(200) token: string;
  @ApiProperty() @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) password: string;
}

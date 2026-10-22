import { Transform } from 'class-transformer';
import {
  Equals,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120)
  nombre!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(10, 128) password!: string;
  @IsIn(['DOCENTE', 'FAMILIAR']) rol!: 'DOCENTE' | 'FAMILIAR';
}
export class TokenDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/) token!: string;
}
export class RecoverDto {
  @IsEmail() @MaxLength(254) email!: string;
}
export class ResetPasswordDto extends TokenDto {
  @IsString() @Length(10, 128) password!: string;
}
export class LoginDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(1, 128) password!: string;
  @IsOptional() @IsString() @Matches(/^\d{6}$/) codigoMfa?: string;
  @IsOptional() @IsString() @Matches(/^[a-f0-9]{24}$/) codigoRecuperacion?: string;
}
export class StudentAccountLoginDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(/^[a-z0-9_]{3,30}$/)
  usuario!: string;
  @IsString() @Length(1, 128) password!: string;
}
export class StudentAccountRegisterDto extends StudentAccountLoginDto {
  @IsString() @Length(8, 128) declare password: string;
  @IsInt() @Min(6) @Max(12) edad!: number;
}
export class StudentRecoveryRequestDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(/^[a-z0-9_]{3,30}$/)
  usuario!: string;
}
export class StudentRecoveryResetDto extends TokenDto {
  @IsString() @Length(8, 128) password!: string;
}
export class LinkStudentAccountDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(/^[a-z0-9_]{3,30}$/)
  usuario!: string;
  @IsString() @Length(1, 40) versionPolitica!: string;
  @Equals(true) aceptado!: boolean;
}
export class CreateConsentDto {
  @IsIn(['PARENTAL', 'INSTITUCIONAL']) tipo!: 'PARENTAL' | 'INSTITUCIONAL';
  @IsOptional() @IsUUID() institucionId?: string;
  @IsString() @Length(1, 40) versionPolitica!: string;
  @IsString() @Length(1, 60) medio!: string;
  @IsString() @MinLength(1) @MaxLength(1024) evidenciaUri!: string;
  @Equals(true) aceptado!: boolean;
}
export class CreateStudentDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 60)
  alias!: string;
  @IsInt() @Min(2000) @Max(2200) anioNacimiento!: number;
  @IsInt() @Min(1) @Max(12) mesNacimiento!: number;
  @IsString() @Matches(/^[A-Z0-9_-]{1,60}$/) avatarCodigo!: string;
  @IsString() @Matches(/^\d{4}$/) pin!: string;
  @IsUUID() consentimientoId!: string;
}
export class PinDto {
  @IsString() @Matches(/^\d{4}$/) pin!: string;
}
export class StudentLoginDto extends PinDto {
  @IsUUID() estudianteId!: string;
  @IsOptional() @IsString() @Matches(/^[a-f0-9]{64}$/) dispositivoToken?: string;
  @IsOptional() @IsString() @Matches(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/) codigoAula?: string;
}
export class ClassroomDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)
  codigoAula!: string;
}
export class FamilyContextDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/) dispositivoToken!: string;
}
export class MfaConfigureDto {
  @IsString() @Length(1, 128) password!: string;
}
export class MfaEnableDto {
  @IsString() @Matches(/^\d{6}$/) codigo!: string;
}

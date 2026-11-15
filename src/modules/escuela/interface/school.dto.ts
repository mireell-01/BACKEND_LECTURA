import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  IsISO8601,
  IsIn,
} from 'class-validator';

export class CreateClassDto {
  @IsUUID() id!: string;
  @IsUUID() institucionId!: string;
  @IsUUID() consentimientoId!: string;
  @IsString() @Length(1, 100) nombre!: string;
  @IsInt() @Min(1) @Max(6) grado!: number;
  @IsInt() @Min(2020) @Max(2100) anioLectivo!: number;
}
export class SchoolStudentDto {
  @IsUUID() id!: string;
  @IsString() @Length(1, 60) alias!: string;
  @IsInt() @Min(2000) @Max(2200) anioNacimiento!: number;
  @IsInt() @Min(1) @Max(12) mesNacimiento!: number;
  @IsString() @Matches(/^\d{4}$/) pin!: string;
  @IsString() @IsIn(['BUHO', 'ZORRO', 'CONEJO', 'OSO', 'GATO', 'COLIBRI']) avatarCodigo!: string;
}
export class ImportStudentsCsvDto {
  @IsString() @Length(1, 100000) csv!: string;
}
/** Estudiantes elegidos para recibir una tarjeta con PIN nuevo. */
export class AccessCardsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(45)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  estudianteIds!: string[];
}
export class AssignReadingDto {
  @IsUUID() id!: string;
  @IsOptional() @IsUUID() versionId?: string;
  @IsOptional() @IsUUID() misionId?: string;
  @IsString() @Length(1, 160) titulo!: string;
  @IsISO8601({ strict: true }) fechaLimite!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(45)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  estudianteIds!: string[];
}
/** Mensaje corto de ánimo de la docente para un estudiante. */
export class TeacherMessageDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 140)
  texto!: string;
}
export class ReviewAnswerDto {
  @IsInt() @Min(1) @Max(3) nivel!: number;
  @IsOptional() @IsString() @MaxLength(1000) retroalimentacion?: string;
}

/** Código de aula que el estudiante recibe de su docente para pedir unirse. */
export class JoinClassDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)
  codigoAula!: string;
}
/** Decisión de la docente sobre una solicitud para unirse al aula. */
export class JoinDecisionDto {
  @IsBoolean() aceptar!: boolean;
}

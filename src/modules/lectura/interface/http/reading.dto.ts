import { IsBoolean, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AnswerContent } from '../../domain/reading-rules';

export class StartReadingDto {
  @IsUUID() versionId!: string;
  @IsUUID() idempotencyKey!: string;
  @IsOptional() @IsBoolean() repetir?: boolean;
}
export class ReadingTextDto {
  @IsString() @MaxLength(500) texto!: string;
}
export class ReadingAnswerDto {
  @IsUUID() itemId!: string;
  @IsUUID() idempotencyKey!: string;
  @IsObject() contenido!: AnswerContent;
}

import { IsObject, IsUUID } from 'class-validator';
import { AnswerContent } from '../../lectura/domain/reading-rules';

export class DiagnosticAnswerDto {
  @IsUUID() itemId!: string;
  @IsObject() contenido!: AnswerContent;
  @IsUUID() idempotencyKey!: string;
}

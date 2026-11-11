import { IsObject, IsUUID } from 'class-validator';
import { AnswerContent } from '../../lectura/domain/reading-rules';

export class AnswerDailyChallengeDto {
  @IsUUID() itemId!: string;
  @IsObject() contenido!: AnswerContent;
}

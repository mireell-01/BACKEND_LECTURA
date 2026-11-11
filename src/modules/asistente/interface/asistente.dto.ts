import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { MAX_MESSAGE_LENGTH, SHORTCUTS, Shortcut } from '../domain/assistant-rules';

export class AssistantTurnDto {
  @IsOptional() @IsString() @MaxLength(MAX_MESSAGE_LENGTH) mensaje?: string;
  @IsOptional() @IsIn(SHORTCUTS) atajo?: Shortcut;
}
export class AssistantActivationDto {
  @IsBoolean() activo!: boolean;
}
export class ClassAssistantActivationDto {
  @IsBoolean() activo!: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  estudianteIds?: string[];
}
export class PlatformAssistantDto {
  @IsBoolean() habilitado!: boolean;
}

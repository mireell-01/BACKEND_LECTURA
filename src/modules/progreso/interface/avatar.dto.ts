import { IsIn } from 'class-validator';
import { STUDENT_AVATARS, StudentAvatar } from '../domain/avatars';

export class StudentAvatarDto {
  @IsIn(STUDENT_AVATARS) avatarCodigo!: StudentAvatar;
}

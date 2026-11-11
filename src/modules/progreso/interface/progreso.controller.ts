import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../../iam/interface/http/guards/iam-auth.guard';
import { ProgresoService } from '../progreso.service';
import { StudentAvatarDto } from './avatar.dto';

@Controller('yo')
@UseGuards(IamAuthGuard)
export class ProgresoController {
  constructor(private readonly service: ProgresoService) {}
  @Get('perfil-lector') profile(@CurrentActor() actor: Actor) {
    return this.service.profile(actor);
  }
  @Get('recomendaciones') async recommendations(@CurrentActor() actor: Actor) {
    return { recomendaciones: (await this.service.profile(actor)).recomendaciones };
  }
  @Get('familia/perfiles-progreso') familyProfiles(@CurrentActor() actor: Actor) {
    return this.service.familyProfiles(actor);
  }
  @Put('avatar') avatar(@CurrentActor() actor: Actor, @Body() body: StudentAvatarDto) {
    return this.service.changeAvatar(actor, body.avatarCodigo);
  }
}

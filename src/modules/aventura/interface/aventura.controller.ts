import { Controller, Get, UseGuards } from '@nestjs/common';
import { Actor } from '../../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { AventuraService } from '../aventura.service';

@Controller('aventura')
@UseGuards(IamAuthGuard)
export class AventuraController {
  constructor(private readonly service: AventuraService) {}

  @Get('mapa')
  mapa(@CurrentActor() actor: Actor) {
    return this.service.mapa(actor);
  }
}

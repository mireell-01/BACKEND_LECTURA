import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Actor } from '../../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { GamificacionService } from '../gamificacion.service';
import { AnswerDailyChallengeDto } from './reto.dto';

@Controller('yo')
@UseGuards(IamAuthGuard)
export class GamificacionController {
  constructor(private readonly service: GamificacionService) {}

  @Get('pasaporte')
  passport(@CurrentActor() actor: Actor) {
    return this.service.passport(actor);
  }

  @Get('liga')
  league(@CurrentActor() actor: Actor) {
    return this.service.league(actor);
  }

  @Get('reto-del-dia')
  dailyChallenge(@CurrentActor() actor: Actor) {
    return this.service.dailyChallenge(actor);
  }

  @Post('reto-del-dia/respuestas')
  answerDailyChallenge(@CurrentActor() actor: Actor, @Body() input: AnswerDailyChallengeDto) {
    return this.service.answerDailyChallenge(actor, input.itemId, input.contenido);
  }
}

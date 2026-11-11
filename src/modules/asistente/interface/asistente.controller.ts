import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Actor, CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { AsistenteService } from '../asistente.service';
import {
  AssistantActivationDto,
  AssistantTurnDto,
  ClassAssistantActivationDto,
  PlatformAssistantDto,
} from './asistente.dto';

/** RF-072 a RF-074: el asistente durante la lectura, solo para el propio estudiante. */
@Controller('sesiones-lectura')
@UseGuards(IamAuthGuard)
@Throttle({ default: { limit: 180, ttl: 60000 } })
export class AsistenteLecturaController {
  constructor(private readonly service: AsistenteService) {}
  @Get(':id/asistente') state(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.state(actor, id);
  }
  @Post(':id/asistente/turnos') turn(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssistantTurnDto,
  ) {
    return this.service.turn(actor, id, body);
  }
}

/** RF-072: la familia o la docente activan el asistente; la administración lo habilita. */
@Controller()
@UseGuards(IamAuthGuard)
export class AsistenteActivacionController {
  constructor(private readonly service: AsistenteService) {}
  @Get('familia/asistente') familyList(@CurrentActor() actor: Actor) {
    return this.service.familyList(actor);
  }
  @Put('familia/estudiantes/:id/asistente') familySet(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssistantActivationDto,
  ) {
    return this.service.familySet(actor, id, body.activo);
  }
  @Get('aulas/:id/asistente') classList(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.classList(actor, id);
  }
  @Put('aulas/:id/asistente') classSet(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ClassAssistantActivationDto,
  ) {
    return this.service.classSet(actor, id, body.activo, body.estudianteIds);
  }
  @Get('respuestas/:id/borrador-retroalimentacion') draft(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.draft(actor, id);
  }
  @Get('administracion/asistente') platformGet(@CurrentActor() actor: Actor) {
    return this.service.platformGet(actor);
  }
  @Put('administracion/asistente') platformSet(
    @CurrentActor() actor: Actor,
    @Body() body: PlatformAssistantDto,
  ) {
    return this.service.platformSet(actor, body.habilitado);
  }
}

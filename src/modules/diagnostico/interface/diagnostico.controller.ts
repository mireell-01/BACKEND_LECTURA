import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Actor } from '../../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { DiagnosticAnswerDto } from './diagnostico.dto';
import { DiagnosticoService } from '../diagnostico.service';

@Controller('diagnosticos')
@UseGuards(IamAuthGuard)
export class DiagnosticoController {
  constructor(private readonly diagnostics: DiagnosticoService) {}

  @Post()
  start(@CurrentActor() actor: Actor) {
    return this.diagnostics.iniciar(actor);
  }

  @Get(':id/siguiente-item')
  next(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.diagnostics.siguiente(actor, id);
  }

  @Post(':id/respuestas')
  answer(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: DiagnosticAnswerDto,
  ) {
    return this.diagnostics.responder(
      actor,
      id,
      input.itemId,
      input.contenido,
      input.idempotencyKey,
    );
  }

  @Post(':id/pausar')
  pause(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.diagnostics.pausar(actor, id);
  }

  @Post(':id/finalizar')
  finish(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.diagnostics.finalizar(actor, id);
  }
}

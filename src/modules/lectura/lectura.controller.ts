import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../iam/interface/http/guards/iam-auth.guard';
import { ReadingService } from './reading.service';
import { ReadingAnswerDto, ReadingTextDto, StartReadingDto } from './interface/http/reading.dto';
import { Throttle } from '@nestjs/throttler';

@Controller('sesiones-lectura')
@UseGuards(IamAuthGuard)
@Throttle({ default: { limit: 180, ttl: 60000 } })
export class LecturaController {
  constructor(private readonly service: ReadingService) {}
  @Post() start(@CurrentActor() actor: Actor, @Body() body: StartReadingDto) {
    return this.service.start(actor, body);
  }
  @Get(':id') get(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(actor, id);
  }
  @Put(':id/prediccion') prediction(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReadingTextDto,
  ) {
    return this.service.prediction(actor, id, body.texto);
  }
  @Post(':id/respuestas') answer(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReadingAnswerDto,
  ) {
    return this.service.answer(actor, id, body);
  }
  @Post(':id/items/:itemId/pistas') hint(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.service.hint(actor, id, itemId);
  }
  @Post(':id/finalizar') finish(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReadingTextDto,
  ) {
    return this.service.finish(actor, id, body.texto);
  }
}

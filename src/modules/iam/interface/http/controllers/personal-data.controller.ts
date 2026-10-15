import { Controller, Get, Param, ParseUUIDPipe, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { PersonalDataQueries } from '../../../application/ports/personal-data';
import { Actor } from '../../../domain/entities/identity';
import { IamError } from '../../../domain/errors/iam-error';
import { CurrentActor, IamAuthGuard } from '../guards/iam-auth.guard';

@Controller('datos-personales')
export class PersonalDataController {
  constructor(private readonly queries: PersonalDataQueries) {}
  @Get()
  @UseGuards(IamAuthGuard)
  list(@CurrentActor() actor: Actor) {
    if (actor.tipo !== 'ADULTO')
      throw new IamError('ACCESO_DENEGADO', 'Se requiere una cuenta adulta', 403);
    return this.queries.list(actor.id);
  }
  @Get(':id/:formato')
  async download(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('formato') format: string,
    @Query('vence') expires: string,
    @Query('firma') signature: string,
    @Res() response: Response,
  ) {
    const bytes = await this.queries.download(id, format, expires, signature);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="LectoAventura-${id}.${format}"`,
    );
    response
      .type(format === 'pdf' ? 'application/pdf' : 'application/json')
      .send(Buffer.from(bytes));
  }
}

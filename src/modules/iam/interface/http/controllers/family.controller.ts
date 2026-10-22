import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Actor } from '../../../domain/entities/identity';
import { FamilyUseCases } from '../../../application/use-cases/family.use-cases';
import { CreateConsentDto, CreateStudentDto, LinkStudentAccountDto, PinDto } from '../dto/iam.dto';
import { CurrentActor, IamAuthGuard } from '../guards/iam-auth.guard';

@Controller()
@UseGuards(IamAuthGuard)
export class FamilyController {
  constructor(private readonly families: FamilyUseCases) {}
  @Get('consentimientos')
  consents(@CurrentActor() actor: Actor) {
    return this.families.listConsents(actor);
  }
  @Post('consentimientos')
  consent(@CurrentActor() actor: Actor, @Body() input: CreateConsentDto) {
    return this.families.createConsent(actor, input);
  }
  @Delete('consentimientos/:id')
  @HttpCode(204)
  revoke(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.families.revokeConsent(actor, id);
  }
  @Post('estudiantes')
  student(@CurrentActor() actor: Actor, @Body() input: CreateStudentDto) {
    return this.families.createStudent(actor, input);
  }
  @Get('estudiantes')
  students(@CurrentActor() actor: Actor) {
    return this.families.listStudents(actor);
  }
  @Post('estudiantes/vincular-cuenta')
  linkStudentAccount(@CurrentActor() actor: Actor, @Body() input: LinkStudentAccountDto) {
    return this.families.linkStudentAccount(actor, input);
  }
  @Post('estudiantes/:id/restablecer-pin')
  @HttpCode(204)
  pin(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: PinDto,
  ) {
    return this.families.resetPin(actor, id, input.pin);
  }
  @Post('dispositivos-familiares')
  device(@CurrentActor() actor: Actor) {
    return this.families.createDevice(actor);
  }
  @Post('estudiantes/:id/exportar')
  @HttpCode(202)
  export(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.families.requestData(actor, id, 'EXPORTACION');
  }
  @Delete('estudiantes/:id')
  @HttpCode(202)
  delete(@CurrentActor() actor: Actor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.families.requestData(actor, id, 'ELIMINACION');
  }
}

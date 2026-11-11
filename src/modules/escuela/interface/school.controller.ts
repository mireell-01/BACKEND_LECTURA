import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Actor, CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { SchoolService } from '../school.service';
import {
  AssignReadingDto,
  CreateClassDto,
  ImportStudentsCsvDto,
  ReviewAnswerDto,
  SchoolStudentDto,
} from './school.dto';

@Controller()
@UseGuards(IamAuthGuard)
export class SchoolController {
  constructor(private readonly service: SchoolService) {}
  @Get('aulas/contexto') context(@CurrentActor() a: Actor) {
    return this.service.context(a);
  }
  @Get('aulas') list(@CurrentActor() a: Actor) {
    return this.service.list(a);
  }
  @Post('aulas') create(@CurrentActor() a: Actor, @Body() b: CreateClassDto) {
    return this.service.create(a, b);
  }
  @Post('aulas/:id/archivo') archive(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.archive(a, id);
  }
  @Get('aulas/:id') detail(@CurrentActor() a: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(a, id);
  }
  @Get('aulas/:id/estudiantes/:estudianteId/detalle') studentHistory(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('estudianteId', ParseUUIDPipe) studentId: string,
  ) {
    return this.service.studentHistory(a, id, studentId);
  }
  @Get('aulas/:id/misiones-disponibles') missions(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.assignableMissions(a, id);
  }
  @Post('aulas/:id/estudiantes') enroll(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: SchoolStudentDto,
  ) {
    return this.service.enroll(a, id, b);
  }
  @Post('aulas/:id/matriculas/importacion') importStudents(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ImportStudentsCsvDto,
  ) {
    return this.service.importStudents(a, id, b.csv);
  }
  @Post('aulas/:id/asignaciones') assign(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: AssignReadingDto,
  ) {
    return this.service.assign(a, id, b);
  }
  @Get('aulas/:id/respuestas-abiertas') pending(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.pending(a, id);
  }
  @Post('respuestas/:id/valoracion') review(
    @CurrentActor() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ReviewAnswerDto,
  ) {
    return this.service.review(a, id, b);
  }
}

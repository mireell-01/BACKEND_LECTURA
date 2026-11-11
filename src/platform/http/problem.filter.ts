import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { IamError } from '../../modules/iam/domain/errors/iam-error';

@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    let status = 500;
    let detail: string | string[] = 'No se pudo completar la operación';
    let code = 'ERROR_INTERNO';
    if (error instanceof IamError) {
      status = error.status;
      detail = error.message;
      code = error.code;
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      const body = error.getResponse();
      detail =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ?? error.message);
      code = status === 400 ? 'SOLICITUD_INVALIDA' : `HTTP_${status}`;
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ER_DUP_ENTRY'
    ) {
      status = 409;
      detail = 'El registro ya existe';
      code = 'REGISTRO_EXISTENTE';
    } else {
      Logger.error(
        process.env.NODE_ENV === 'test' && error instanceof Error
          ? error.stack || error.message
          : 'Fallo interno durante la solicitud HTTP',
        'ProblemFilter',
      );
    }
    response
      .status(status)
      .type('application/problem+json')
      .json({
        type: `urn:lectoaventura:error:${code.toLowerCase()}`,
        title: code,
        status,
        detail,
        instance: request.path,
      });
  }
}

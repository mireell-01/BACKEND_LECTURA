import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { accountLinkPage } from '../account-link-page';
import { StudentAccountUseCases } from '../../../application/use-cases/student-account.use-cases';
import { StudentAccountLoginDto, StudentAccountRegisterDto } from '../dto/iam.dto';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AccountUseCases } from '../../../application/use-cases/account.use-cases';
import { FamilyUseCases } from '../../../application/use-cases/family.use-cases';
import { MfaUseCases } from '../../../application/use-cases/mfa.use-cases';
import { SessionUseCases } from '../../../application/use-cases/session.use-cases';
import { Actor } from '../../../domain/entities/identity';
import { Environment } from '../../../../../config/environment';
import {
  LoginDto,
  ClassroomDto,
  FamilyContextDto,
  MfaConfigureDto,
  MfaEnableDto,
  RecoverDto,
  RegisterDto,
  ResetPasswordDto,
  StudentRecoveryRequestDto,
  StudentRecoveryResetDto,
  StudentLoginDto,
  TokenDto,
} from '../dto/iam.dto';
import { CurrentActor, IamAuthGuard } from '../guards/iam-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly students: StudentAccountUseCases,
    private readonly accounts: AccountUseCases,
    private readonly sessions: SessionUseCases,
    private readonly families: FamilyUseCases,
    private readonly mfa: MfaUseCases,
    private readonly config: ConfigService<Environment, true>,
  ) {}
  @Get('enlace')
  accountLink(@Res() response: Response) {
    const nonce = randomBytes(24).toString('base64');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
    );
    response.type('html').send(accountLinkPage(nonce));
  }
  private cookie(response: Response, value: string): void {
    response.cookie('lectura_refresh', value, {
      httpOnly: true,
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'strict',
      path: `/${this.config.get('API_PREFIX', { infer: true })}/auth`,
      maxAge: 30 * 86400000,
    });
    response.setHeader('Cache-Control', 'no-store');
  }
  private present(result: Awaited<ReturnType<SessionUseCases['login']>>, response: Response) {
    this.cookie(response, result.refreshToken);
    return {
      accessToken: result.accessToken,
      tokenType: 'Bearer',
      expiresIn: result.expiresIn,
      usuario: { id: result.actor.id, tipo: result.actor.tipo, roles: result.actor.roles },
    };
  }
  @Post('registro')
  register(@Body() input: RegisterDto) {
    return this.accounts.register(input);
  }
  @Post('verificar-correo')
  @HttpCode(200)
  async verify(@Body() input: TokenDto) {
    await this.accounts.verifyEmail(input.token);
    return { mensaje: 'Correo verificado' };
  }
  @Post('reenviar-verificacion')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async resendVerification(@Body() input: RecoverDto) {
    await this.accounts.resendVerification(input.email);
    return { mensaje: 'Si la cuenta está pendiente, recibirá un nuevo enlace' };
  }
  @Post('login')
  @HttpCode(200)
  async login(@Body() input: LoginDto, @Res({ passthrough: true }) response: Response) {
    return this.present(await this.sessions.login(input), response);
  }
  @Post('estudiante/aula')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  classroom(@Body() input: ClassroomDto) {
    return this.families.classroom(input.codigoAula);
  }
  @Post('estudiante/registro')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  registerStudent(@Body() input: StudentAccountRegisterDto) {
    return this.students.register(input);
  }
  @Post('estudiante/recuperar')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async recoverStudent(@Body() input: StudentRecoveryRequestDto) {
    await this.students.requestPasswordRecovery(input);
    return {
      mensaje: 'Si la cuenta tiene un adulto responsable verificado, recibirá instrucciones.',
    };
  }
  @Post('estudiante/restablecer')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async resetStudent(@Body() input: StudentRecoveryResetDto) {
    await this.students.resetStudentPassword(input);
    return { mensaje: 'Contraseña restablecida. Inicia sesión nuevamente.' };
  }
  @Post('estudiante/acceso')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async loginStudentAccount(
    @Body() input: StudentAccountLoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.present(await this.students.login(input), response);
  }
  @Post('estudiante/login')
  @HttpCode(200)
  async studentLogin(
    @Body() input: StudentLoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.present(await this.families.studentLogin(input), response);
  }
  @Post('estudiante/familia')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  familyContext(@Body() input: FamilyContextDto) {
    return this.families.familyContext(input.dispositivoToken);
  }
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = (request.cookies as Record<string, string | undefined> | undefined)
      ?.lectura_refresh;
    if (!token || !/^[a-f0-9]{64}$/.test(token))
      throw new UnauthorizedException('Se requiere la cookie de renovación');
    return this.present(await this.sessions.refresh(token), response);
  }
  @Post('logout')
  @HttpCode(204)
  @UseGuards(IamAuthGuard)
  async logout(@CurrentActor() actor: Actor, @Res({ passthrough: true }) response: Response) {
    await this.sessions.logout(actor);
    response.clearCookie('lectura_refresh', {
      httpOnly: true,
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'strict',
      path: `/${this.config.get('API_PREFIX', { infer: true })}/auth`,
    });
  }
  @Get('me')
  @UseGuards(IamAuthGuard)
  me(@CurrentActor() actor: Actor) {
    return this.accounts.me(actor);
  }
  @Post('recuperar')
  @HttpCode(202)
  async recover(@Body() input: RecoverDto) {
    await this.accounts.recover(input.email);
    return { mensaje: 'Si el correo corresponde a una cuenta activa, recibirá instrucciones' };
  }
  @Post('restablecer')
  @HttpCode(200)
  async reset(@Body() input: ResetPasswordDto) {
    await this.accounts.resetPassword(input.token, input.password);
    return { mensaje: 'Contraseña restablecida. Inicie sesión nuevamente.' };
  }
  @Post('mfa/configurar')
  @UseGuards(IamAuthGuard)
  @HttpCode(200)
  configureMfa(@CurrentActor() actor: Actor, @Body() input: MfaConfigureDto) {
    return this.mfa.configure(actor, input.password);
  }
  @Post('mfa/verificar')
  @UseGuards(IamAuthGuard)
  @HttpCode(200)
  enableMfa(@CurrentActor() actor: Actor, @Body() input: MfaEnableDto) {
    return this.mfa.enable(actor, input.codigo);
  }
}

import { Module } from '@nestjs/common';
import { StudentAccountUseCases } from './application/use-cases/student-account.use-cases';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../../platform/database/database.module';
import { EscuelaIdentityModule } from '../escuela/identity.module';
import { Environment } from '../../config/environment';
import {
  IamUnitOfWork,
  IdentitySecurity,
  SchoolIdentityContext,
} from './application/ports/iam.ports';
import { AccountUseCases } from './application/use-cases/account.use-cases';
import { SessionUseCases } from './application/use-cases/session.use-cases';
import { FamilyUseCases } from './application/use-cases/family.use-cases';
import { MfaUseCases } from './application/use-cases/mfa.use-cases';
import { MysqlIamUnitOfWork } from './infrastructure/adapters/mysql-unit-of-work';
import { NodeIdentitySecurity } from './infrastructure/adapters/node-identity-security';
import { MysqlSchoolIdentityContext } from './infrastructure/adapters/school-identity-context';
import { AuthController } from './interface/http/controllers/auth.controller';
import { FamilyController } from './interface/http/controllers/family.controller';
import { IamAuthGuard } from './interface/http/guards/iam-auth.guard';
import { PersonalDataQueries } from './application/ports/personal-data';
import { MysqlPersonalDataQueries } from './infrastructure/adapters/personal-data-queries';
import { PersonalDataController } from './interface/http/controllers/personal-data.controller';

@Module({
  imports: [
    DatabaseModule,
    EscuelaIdentityModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
      }),
    }),
  ],
  controllers: [AuthController, FamilyController, PersonalDataController],
  providers: [
    {
      provide: StudentAccountUseCases,
      inject: [IamUnitOfWork, IdentitySecurity, SessionUseCases],
      useFactory: (uow: IamUnitOfWork, security: IdentitySecurity, sessions: SessionUseCases) =>
        new StudentAccountUseCases(uow, security, sessions),
    },
    { provide: PersonalDataQueries, useClass: MysqlPersonalDataQueries },
    { provide: IamUnitOfWork, useClass: MysqlIamUnitOfWork },
    { provide: IdentitySecurity, useClass: NodeIdentitySecurity },
    { provide: SchoolIdentityContext, useClass: MysqlSchoolIdentityContext },
    {
      provide: AccountUseCases,
      inject: [IamUnitOfWork, IdentitySecurity, ConfigService],
      useFactory: (
        uow: IamUnitOfWork,
        security: IdentitySecurity,
        config: ConfigService<Environment, true>,
      ) =>
        new AccountUseCases(
          uow,
          security,
          config.get('IAM_REQUIRE_EMAIL_VERIFICATION', { infer: true }),
        ),
    },
    {
      provide: SessionUseCases,
      inject: [IamUnitOfWork, IdentitySecurity, SchoolIdentityContext],
      useFactory: (uow: IamUnitOfWork, security: IdentitySecurity, school: SchoolIdentityContext) =>
        new SessionUseCases(uow, security, school),
    },
    {
      provide: FamilyUseCases,
      inject: [IamUnitOfWork, IdentitySecurity, SchoolIdentityContext, SessionUseCases],
      useFactory: (
        uow: IamUnitOfWork,
        security: IdentitySecurity,
        school: SchoolIdentityContext,
        sessions: SessionUseCases,
      ) => new FamilyUseCases(uow, security, school, sessions),
    },
    {
      provide: MfaUseCases,
      inject: [IamUnitOfWork, IdentitySecurity],
      useFactory: (uow: IamUnitOfWork, security: IdentitySecurity) =>
        new MfaUseCases(uow, security),
    },
    IamAuthGuard,
  ],
  exports: [IamAuthGuard, SessionUseCases, IdentitySecurity],
})
export class IamModule {}

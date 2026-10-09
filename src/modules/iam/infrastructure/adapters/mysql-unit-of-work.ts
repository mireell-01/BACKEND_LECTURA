import { Injectable } from '@nestjs/common';
import { IamUnitOfWork } from '../../application/ports/iam.ports';
import { IamRepository } from '../../domain/repositories/iam.repository';
import { DatabaseService } from '../../../../platform/database/database.service';
import { MysqlIamRepository } from '../persistence/repositories/mysql-iam.repository';

@Injectable()
export class MysqlIamUnitOfWork extends IamUnitOfWork {
  constructor(private readonly database: DatabaseService) {
    super();
  }
  async run<T>(work: (repository: IamRepository) => Promise<T>): Promise<T> {
    const connection = await this.database.pool.getConnection();
    try {
      await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      await connection.beginTransaction();
      const result = await work(new MysqlIamRepository(connection));
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

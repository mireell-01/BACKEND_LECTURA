import { Controller, Get, NotFoundException } from '@nestjs/common';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}
  @Get('reading-test-target')
  async testTarget() {
    if (
      process.env.NODE_ENV !== 'test' ||
      !/^bd_lectura_mod3_test_\d{8}$/.test(process.env.DB_NAME ?? '')
    )
      throw new NotFoundException();
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT DATABASE() AS name,@@port AS port,@@datadir AS dataDir',
    );
    if (rows[0]?.name !== process.env.DB_NAME) throw new NotFoundException();
    return {
      database: rows[0]!.name as string,
      port: Number(rows[0]!.port),
      dataDir: rows[0]!.dataDir as string,
    };
  }
  @Get()
  getStatus(): { status: string; service: string } {
    return { status: 'ok', service: 'backend-lectura' };
  }
}

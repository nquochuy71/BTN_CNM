import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminLogService } from './admin-log.service';
import { AdminLog, AdminLogSchema } from './entities/admin-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: AdminLog.name, schema: AdminLogSchema }]),
  ],
  providers: [AdminLogService],
  exports: [AdminLogService],
})
export class AdminLogModule {}

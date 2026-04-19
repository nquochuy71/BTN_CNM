import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SetupController } from './setup.controller';
import { Account, AccountSchema } from '../account/entities/account.entity';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Account.name, schema: AccountSchema }]),
  ],
  controllers: [SetupController],
})
export class SetupModule {}

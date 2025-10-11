import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from '../users/entities/user.entity';
import { CoachCall } from '../users/entities/coach-call.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';
import { RefundCalculation } from '../tickets/entities/refund-calculation.entity';
import { SeedService } from './seed.service';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DATABASE_HOST'),
        port: configService.get<number>('DATABASE_PORT'),
        username: configService.get<string>('DATABASE_USERNAME'),
        password: configService.get<string>('DATABASE_PASSWORD'),
        database: configService.get<string>('DATABASE_NAME'),
        entities: [
          User,
          CoachCall,
          Order,
          OrderItem,
          Ticket,
          CommunicationLog,
          RefundCalculation,
        ],
        synchronize: configService.get<string>('NODE_ENV') === 'development',
        logging: configService.get<string>('NODE_ENV') === 'development',
        dropSchema: false,
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        migrationsRun: false,
      }),
    }),
    TypeOrmModule.forFeature([
      User,
      CoachCall,
      Order,
      OrderItem,
      Ticket,
      CommunicationLog,
      RefundCalculation,
    ]),
  ],
  providers: [SeedService],
  exports: [SeedService, TypeOrmModule],
})
export class DatabaseModule {}

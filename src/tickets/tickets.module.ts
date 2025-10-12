import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { Ticket } from './entities/ticket.entity';
import { CommunicationLog } from './entities/communication-log.entity';
import { RefundCalculation } from './entities/refund-calculation.entity';
import { User } from '../users/entities/user.entity';
import { EligibilityModule } from '../eligibility/eligibility.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ticket,
      CommunicationLog,
      RefundCalculation,
      User,
    ]),
    EligibilityModule,
  ],
  controllers: [TicketsController],
  providers: [
    TicketsService,
    {
      provide: 'ITicketsService',
      useExisting: TicketsService,
    },
  ],
  exports: [TicketsService, 'ITicketsService'],
})
export class TicketsModule {}

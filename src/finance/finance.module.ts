import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FinanceService } from './finance.service';
import { FinanceController } from './finance.controller';
import { RefundCalculationService } from './refund-calculation.service';
import { RefundCalculation } from '../tickets/entities/refund-calculation.entity';
import { Order } from '../orders/entities/order.entity';
import { User } from '../users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { CommunicationsModule } from '../communications/communications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RefundCalculation,
      Order,
      User,
      Ticket,
    ]),
    CommunicationsModule,
  ],
  controllers: [FinanceController],
  providers: [FinanceService, RefundCalculationService],
  exports: [FinanceService, RefundCalculationService],
})
export class FinanceModule {}
import { Module } from '@nestjs/common';
import { ComplaintsController } from './complaints.controller';
import { ComplaintsService } from './complaints.service';
import { TicketsModule } from '../tickets/tickets.module';
import { EligibilityModule } from '../eligibility/eligibility.module';
import { CommunicationsModule } from '../communications/communications.module';

/**
 * Complaints Module implementing comprehensive review and escalation functionality
 * Following NestJS module pattern with proper dependency injection
 * Integrates with Tickets, Eligibility, and Communications modules
 */
@Module({
  imports: [
    TicketsModule,
    EligibilityModule,
    CommunicationsModule,
  ],
  controllers: [ComplaintsController],
  providers: [ComplaintsService],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
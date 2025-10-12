import { Module } from '@nestjs/common';
import { DoctorController } from './doctor.controller';
import { DoctorService } from './doctor.service';
import { TicketsModule } from '../tickets/tickets.module';
import { EligibilityModule } from '../eligibility/eligibility.module';
import { CommunicationsModule } from '../communications/communications.module';

/**
 * Doctor Module implementing comprehensive consultation functionality
 * Following NestJS module pattern with proper dependency injection
 * Integrates with Tickets, Eligibility, and Communications modules
 */
@Module({
  imports: [
    TicketsModule,
    EligibilityModule,
    CommunicationsModule,
  ],
  controllers: [DoctorController],
  providers: [DoctorService],
  exports: [DoctorService],
})
export class DoctorModule {}
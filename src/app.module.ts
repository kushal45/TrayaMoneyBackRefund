import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { UsersModule } from './users/users.module';
import { EligibilityModule } from './eligibility/eligibility.module';
import { TicketsModule } from './tickets/tickets.module';
import { CommunicationsModule } from './communications/communications.module';
import { DoctorModule } from './doctor/doctor.module';
import { ComplaintsModule } from './complaints/complaints.module';
import { FinanceModule } from './finance/finance.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    DatabaseModule,
    UsersModule,
    EligibilityModule,
    TicketsModule,
    CommunicationsModule,
    DoctorModule,
    ComplaintsModule,
    FinanceModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommunicationsController } from './communications.controller';
import { CommunicationsService } from './communications.service';
import { WhatsAppTemplatesService } from './templates/whatsapp-templates.service';
import { SMSService } from './templates/sms.service';
import { EmailService } from './templates/email.service';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([CommunicationLog]),
  ],
  controllers: [CommunicationsController],
  providers: [
    CommunicationsService,
    WhatsAppTemplatesService,
    SMSService,
    EmailService,
  ],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}
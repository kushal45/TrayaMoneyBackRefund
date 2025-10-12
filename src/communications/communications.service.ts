import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between } from 'typeorm';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';
import {
  WhatsAppTemplatesService,
  TemplateData,
} from './templates/whatsapp-templates.service';
import {
  SMSService,
  SMSTemplateType,
  SMSTemplateData,
} from './templates/sms.service';
import {
  EmailService,
  EmailTemplateType,
  EmailTemplateData,
} from './templates/email.service';
import { CommunicationType, WhatsAppTemplateType } from '../common/enums';

export interface CommunicationResult {
  success: boolean;
  messageId: string;
  communicationLogId?: string;
  timestamp: Date;
  error?: string;
}

export interface SendWhatsAppMessageParams {
  ticketId: string;
  phoneNumber: string;
  templateType: WhatsAppTemplateType;
  templateData: TemplateData;
}

export interface SendSMSParams {
  ticketId: string;
  phoneNumber: string;
  templateType: SMSTemplateType;
  templateData: SMSTemplateData;
}

export interface SendEmailParams {
  ticketId: string;
  email: string;
  templateType: EmailTemplateType;
  templateData: EmailTemplateData;
}

export interface CommunicationFilters {
  ticketId?: string;
  type?: CommunicationType;
  templateType?: WhatsAppTemplateType;
  recipient?: string;
  status?: string;
  startDate?: Date;
  endDate?: Date;
}

@Injectable()
export class CommunicationsService {
  private readonly logger = new Logger(CommunicationsService.name);

  constructor(
    @InjectRepository(CommunicationLog)
    private communicationLogRepository: Repository<CommunicationLog>,
    private whatsAppTemplatesService: WhatsAppTemplatesService,
    private smsService: SMSService,
    private emailService: EmailService,
  ) {}

  async sendWhatsAppMessage(
    params: SendWhatsAppMessageParams,
  ): Promise<CommunicationResult> {
    const { ticketId, phoneNumber, templateType, templateData } = params;

    try {
      // Validate template data
      if (
        !this.whatsAppTemplatesService.validateTemplateData(
          templateType,
          templateData,
        )
      ) {
        throw new Error('Invalid template data for WhatsApp message');
      }

      // Generate message from template
      const message = this.whatsAppTemplatesService.getTemplate(
        templateType,
        templateData,
      );

      // Simulate WhatsApp sending (stub)
      const result = await this.simulateWhatsAppSend(phoneNumber, message);

      // Create communication log
      const communicationLog = await this.createCommunicationLog({
        ticketId,
        type: CommunicationType.WHATSAPP,
        recipient: phoneNumber,
        templateType,
        message,
        templateData,
        status: result.success ? 'SENT' : 'FAILED',
        sentAt: result.success ? result.timestamp : undefined,
        errorMessage: result.error || undefined,
        externalMessageId: result.messageId,
      });

      this.logger.log(
        `WhatsApp message ${result.success ? 'sent' : 'failed'} for ticket ${ticketId}`,
      );

      return {
        success: result.success,
        messageId: result.messageId,
        communicationLogId: communicationLog.id,
        timestamp: result.timestamp,
        error: result.error,
      };
    } catch (error) {
      this.logger.error(
        `Failed to send WhatsApp message for ticket ${ticketId}:`,
        error,
      );

      // Create error log
      await this.createCommunicationLog({
        ticketId,
        type: CommunicationType.WHATSAPP,
        recipient: phoneNumber,
        templateType,
        message: 'Failed to generate message',
        templateData,
        status: 'FAILED',
        sentAt: undefined,
        errorMessage: error.message,
        externalMessageId: `ERROR_${Date.now()}`,
      });

      return {
        success: false,
        messageId: `ERROR_${Date.now()}`,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  async sendSMSMessage(params: SendSMSParams): Promise<CommunicationResult> {
    const { ticketId, phoneNumber, templateType, templateData } = params;

    try {
      // Send SMS using SMS service
      const result = await this.smsService.sendTemplatedSMS(
        phoneNumber,
        templateType,
        templateData,
        ticketId,
      );

      // Create communication log
      const communicationLog = await this.createCommunicationLog({
        ticketId,
        type: CommunicationType.SMS,
        recipient: phoneNumber,
        templateType: undefined, // SMS doesn't use WhatsApp template types
        message: result.message,
        templateData,
        status: result.success ? 'SENT' : 'FAILED',
        sentAt: result.success ? result.timestamp : undefined,
        errorMessage: result.error || undefined,
        externalMessageId: result.messageId,
      });

      this.logger.log(
        `SMS message ${result.success ? 'sent' : 'failed'} for ticket ${ticketId}`,
      );

      return {
        success: result.success,
        messageId: result.messageId,
        communicationLogId: communicationLog.id,
        timestamp: result.timestamp,
        error: result.error,
      };
    } catch (error) {
      this.logger.error(`Failed to send SMS for ticket ${ticketId}:`, error);
      return {
        success: false,
        messageId: `ERROR_${Date.now()}`,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  async sendEmailMessage(
    params: SendEmailParams,
  ): Promise<CommunicationResult> {
    const { ticketId, email, templateType, templateData } = params;

    try {
      // Validate email
      if (!this.emailService.validateEmail(email)) {
        throw new Error('Invalid email address');
      }

      // Send email using email service
      const result = await this.emailService.sendTemplatedEmail(
        email,
        templateType,
        templateData,
        ticketId,
      );

      // Create communication log
      const communicationLog = await this.createCommunicationLog({
        ticketId,
        type: CommunicationType.EMAIL,
        recipient: email.substring(0, 15),
        templateType: undefined, // Email doesn't use WhatsApp template types
        message: result.subject, // Store subject as message for emails
        templateData,
        status: result.success ? 'SENT' : 'FAILED',
        sentAt: result.success ? result.timestamp : undefined,
        errorMessage: result.error || undefined,
        externalMessageId: result.messageId,
      });

      this.logger.log(
        `Email ${result.success ? 'sent' : 'failed'} for ticket ${ticketId}`,
      );

      return {
        success: result.success,
        messageId: result.messageId,
        communicationLogId: communicationLog.id,
        timestamp: result.timestamp,
        error: result.error,
      };
    } catch (error) {
      this.logger.error(`Failed to send email for ticket ${ticketId}:`, error);
      return {
        success: false,
        messageId: `ERROR_${Date.now()}`,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  async sendTicketCreatedNotifications(
    ticketId: string,
    customerData: {
      name: string;
      phoneNumber: string;
      email?: string;
      tat?: string;
      slot?: string;
    },
  ): Promise<{
    whatsapp: CommunicationResult;
    sms: CommunicationResult;
    email?: CommunicationResult;
  }> {
    const { name, phoneNumber, email, tat, slot } = customerData;

    // Send WhatsApp notification
    const whatsappResult = await this.sendWhatsAppMessage({
      ticketId,
      phoneNumber,
      templateType: WhatsAppTemplateType.TICKET_CREATED,
      templateData: {
        name,
        ticketId,
        tat: tat || '24-48 hours',
        slot: slot || 'Will be communicated soon',
        supportNumber: '+91-7777060333',
      },
    });

    // Send SMS notification
    const smsResult = await this.sendSMSMessage({
      ticketId,
      phoneNumber,
      templateType: SMSTemplateType.TICKET_CONFIRMATION,
      templateData: {
        name,
        ticketId,
        supportNumber: '+91-7777060333',
      },
    });

    // Send email notification if email is provided
    let emailResult: CommunicationResult | undefined;
    if (email) {
      emailResult = await this.sendEmailMessage({
        ticketId,
        email,
        templateType: EmailTemplateType.TICKET_CONFIRMATION,
        templateData: {
          name,
          ticketId,
          supportEmail: 'support@traya.health',
          supportNumber: '+91-7777060333',
        },
      });
    }

    return {
      whatsapp: whatsappResult,
      sms: smsResult,
      email: emailResult,
    };
  }

  async sendRefundApprovedNotifications(
    ticketId: string,
    customerData: {
      name: string;
      phoneNumber: string;
      email?: string;
      amount: number;
      refundMethod: string;
      trackingId?: string;
      bankDetailsLink?: string;
    },
  ): Promise<{
    whatsapp: CommunicationResult;
    sms: CommunicationResult;
    email?: CommunicationResult;
  }> {
    const {
      name,
      phoneNumber,
      email,
      amount,
      refundMethod,
      trackingId,
      bankDetailsLink,
    } = customerData;

    // Send WhatsApp notification
    const whatsappResult = await this.sendWhatsAppMessage({
      ticketId,
      phoneNumber,
      templateType: WhatsAppTemplateType.REFUND_APPROVED,
      templateData: {
        name,
        ticketId,
        amount,
        refundMethod,
        processingTime: '5-7 business days',
        trackingId: trackingId || 'Will be shared soon',
        bankDetailsLink,
        supportNumber: '+91-7777060333',
      },
    });

    // Send SMS notification
    const smsResult = await this.sendSMSMessage({
      ticketId,
      phoneNumber,
      templateType: SMSTemplateType.REFUND_APPROVED,
      templateData: {
        name,
        ticketId,
        amount,
        refundTrackingId: trackingId || `REF_${ticketId}_${Date.now()}`,
        supportNumber: '+91-7777060333',
      },
    });

    // Send email notification if email is provided
    let emailResult: CommunicationResult | undefined;
    if (email) {
      emailResult = await this.sendEmailMessage({
        ticketId,
        email,
        templateType: EmailTemplateType.REFUND_APPROVED,
        templateData: {
          name,
          ticketId,
          amount,
          refundMethod,
          processingTime: '5-7 business days',
          refundTrackingId: trackingId || `REF_${ticketId}_${Date.now()}`,
          bankDetailsLink,
          supportEmail: 'support@traya.health',
          supportNumber: '+91-7777060333',
        },
      });
    }

    return {
      whatsapp: whatsappResult,
      sms: smsResult,
      email: emailResult,
    };
  }

  async sendRefundRejectedNotifications(
    ticketId: string,
    customerData: {
      name: string;
      phoneNumber: string;
      email?: string;
      reason: string;
    },
  ): Promise<{
    whatsapp: CommunicationResult;
    sms: CommunicationResult;
    email?: CommunicationResult;
  }> {
    const { name, phoneNumber, email, reason } = customerData;

    // Send WhatsApp notification
    const whatsappResult = await this.sendWhatsAppMessage({
      ticketId,
      phoneNumber,
      templateType: WhatsAppTemplateType.REFUND_REJECTED,
      templateData: {
        name,
        ticketId,
        reason,
        supportNumber: '+91-7777060333',
      },
    });

    // Send SMS notification
    const smsResult = await this.sendSMSMessage({
      ticketId,
      phoneNumber,
      templateType: SMSTemplateType.REFUND_REJECTED,
      templateData: {
        name,
        ticketId,
        reason,
        supportNumber: '+91-7777060333',
      },
    });

    // Send email notification if email is provided
    let emailResult: CommunicationResult | undefined;
    if (email) {
      emailResult = await this.sendEmailMessage({
        ticketId,
        email,
        templateType: EmailTemplateType.REFUND_REJECTED,
        templateData: {
          name,
          ticketId,
          reason,
          supportEmail: 'support@traya.health',
          supportNumber: '+91-7777060333',
        },
      });
    }

    return {
      whatsapp: whatsappResult,
      sms: smsResult,
      email: emailResult,
    };
  }

  async getCommunications(
    filters: CommunicationFilters = {},
    page = 1,
    limit = 10,
  ): Promise<{
    communications: CommunicationLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const whereClause: FindOptionsWhere<CommunicationLog> = {};

    if (filters.ticketId) {
      whereClause.ticketId = filters.ticketId;
    }
    if (filters.type) {
      whereClause.type = filters.type;
    }
    if (filters.templateType) {
      whereClause.templateType = filters.templateType;
    }
    if (filters.recipient) {
      whereClause.recipient = filters.recipient;
    }
    if (filters.status) {
      whereClause.status = filters.status;
    }
    if (filters.startDate && filters.endDate) {
      whereClause.createdAt = Between(filters.startDate, filters.endDate);
    }

    const [communications, total] =
      await this.communicationLogRepository.findAndCount({
        where: whereClause,
        order: { createdAt: 'DESC' },
        take: limit,
        skip: (page - 1) * limit,
        relations: ['ticket'],
      });

    return {
      communications,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getCommunicationsByTicket(
    ticketId: string,
  ): Promise<CommunicationLog[]> {
    return this.communicationLogRepository.find({
      where: { ticketId },
      order: { createdAt: 'ASC' },
    });
  }

  async getCommunicationById(id: string): Promise<CommunicationLog> {
    const communication = await this.communicationLogRepository.findOne({
      where: { id },
      relations: ['ticket'],
    });

    if (!communication) {
      throw new NotFoundException(`Communication with ID ${id} not found`);
    }

    return communication;
  }

  async updateCommunicationStatus(
    id: string,
    status: string,
    deliveredAt?: Date,
    errorMessage?: string,
  ): Promise<CommunicationLog> {
    const communication = await this.getCommunicationById(id);

    communication.status = status;
    if (deliveredAt) {
      communication.deliveredAt = deliveredAt;
    }
    if (errorMessage) {
      communication.errorMessage = errorMessage;
    }

    return this.communicationLogRepository.save(communication);
  }

  private async createCommunicationLog(data: {
    ticketId: string;
    type: CommunicationType;
    recipient: string;
    templateType?: WhatsAppTemplateType;
    message: string;
    templateData: any;
    status: string;
    sentAt?: Date;
    errorMessage?: string;
    externalMessageId: string;
  }): Promise<CommunicationLog> {
    const communicationLog = this.communicationLogRepository.create({
      ticketId: data.ticketId,
      type: data.type,
      recipient: data.recipient.substring(0, 16),
      templateType: data.templateType,
      message: data.message,
      templateData: data.templateData,
      status: data.status,
      sentAt: data.sentAt,
      errorMessage: data.errorMessage,
      externalMessageId: data.externalMessageId,
    });

    return this.communicationLogRepository.save(communicationLog);
  }

  private async simulateWhatsAppSend(
    phoneNumber: string,
    message: string,
  ): Promise<{
    success: boolean;
    messageId: string;
    timestamp: Date;
    error?: string;
  }> {
    // Simulate WhatsApp sending delay
    await this.simulateNetworkDelay();

    // Generate mock message ID
    const messageId = `WA_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Log the WhatsApp message (simulating actual WhatsApp Business API)
    this.logger.log(`[WhatsApp] To: ${phoneNumber}`);
    this.logger.log(`[Message ID: ${messageId}] ${message}`);

    // Simulate occasional failures (5% failure rate)
    if (Math.random() < 0.05) {
      const error = 'WhatsApp API rate limit exceeded or invalid phone number';
      this.logger.error(
        `[WhatsApp FAILED] To: ${phoneNumber}, Error: ${error}`,
      );
      return {
        success: false,
        messageId,
        timestamp: new Date(),
        error,
      };
    }

    return {
      success: true,
      messageId,
      timestamp: new Date(),
    };
  }

  private async simulateNetworkDelay(): Promise<void> {
    // Simulate network delay (100-300ms for WhatsApp)
    const delay = Math.floor(Math.random() * 200) + 100;
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  // Utility methods for getting template information
  getWhatsAppTemplateTypes(): WhatsAppTemplateType[] {
    return this.whatsAppTemplatesService.getAllTemplateTypes();
  }

  getSMSTemplateTypes(): SMSTemplateType[] {
    return this.smsService.getAllTemplateTypes();
  }

  getEmailTemplateTypes(): EmailTemplateType[] {
    return this.emailService.getAllTemplateTypes();
  }
}

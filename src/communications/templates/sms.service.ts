import { Injectable, Logger } from '@nestjs/common';

export interface SMSTemplateData {
  name?: string;
  ticketId?: string;
  amount?: number;
  reason?: string;
  supportNumber?: string;
  otp?: string;
  appointmentTime?: string;
  refundTrackingId?: string;
}

export enum SMSTemplateType {
  TICKET_CONFIRMATION = 'TICKET_CONFIRMATION',
  REFUND_APPROVED = 'REFUND_APPROVED',
  REFUND_REJECTED = 'REFUND_REJECTED',
  APPOINTMENT_REMINDER = 'APPOINTMENT_REMINDER',
  OTP_VERIFICATION = 'OTP_VERIFICATION',
  CALL_MISSED = 'CALL_MISSED',
}

@Injectable()
export class SMSService {
  private readonly logger = new Logger(SMSService.name);

  private templates: Record<SMSTemplateType, (data: SMSTemplateData) => string> = {
    [SMSTemplateType.TICKET_CONFIRMATION]: (data: SMSTemplateData) =>
      `Hi ${data.name || 'Customer'}, your Money Back ticket ${data.ticketId} has been created. You'll receive a call from our doctor soon. Support: ${data.supportNumber || '+91-7777060333'} - Team Traya`,

    [SMSTemplateType.REFUND_APPROVED]: (data: SMSTemplateData) =>
      `Great news! Your refund of Rs.${data.amount} for ticket ${data.ticketId} has been approved. Processing time: 5-7 days. Tracking ID: ${data.refundTrackingId} - Team Traya`,

    [SMSTemplateType.REFUND_REJECTED]: (data: SMSTemplateData) =>
      `Your refund request ${data.ticketId} has been reviewed. Reason: ${data.reason}. Contact us at ${data.supportNumber || '+91-7777060333'} for clarifications - Team Traya`,

    [SMSTemplateType.APPOINTMENT_REMINDER]: (data: SMSTemplateData) =>
      `Reminder: Doctor consultation for ticket ${data.ticketId} at ${data.appointmentTime}. Please be available. To reschedule: ${data.supportNumber || '+91-7777060333'} - Team Traya`,

    [SMSTemplateType.OTP_VERIFICATION]: (data: SMSTemplateData) =>
      `Your OTP for Traya refund verification is ${data.otp}. Valid for 10 minutes. Do not share with anyone. - Team Traya`,

    [SMSTemplateType.CALL_MISSED]: (data: SMSTemplateData) =>
      `We tried calling for ticket ${data.ticketId} but couldn't connect. Please call back at ${data.supportNumber || '+91-7777060333'} to reschedule - Team Traya`,
  };

  async sendSMS(phoneNumber: string, message: string, ticketId?: string): Promise<{
    success: boolean;
    messageId: string;
    timestamp: Date;
    error?: string;
  }> {
    try {
      // Simulate SMS sending delay
      await this.simulateNetworkDelay();

      // Generate mock message ID
      const messageId = `SMS_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Log the SMS (simulating actual SMS gateway)
      this.logger.log(`[SMS SENT] To: ${phoneNumber}`);
      this.logger.log(`[Message ID: ${messageId}] ${message}`);
      
      if (ticketId) {
        this.logger.log(`[Ticket ID: ${ticketId}]`);
      }

      // Simulate occasional failures (5% failure rate)
      if (Math.random() < 0.05) {
        const error = 'Network timeout or invalid phone number';
        this.logger.error(`[SMS FAILED] To: ${phoneNumber}, Error: ${error}`);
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

    } catch (error) {
      this.logger.error(`[SMS ERROR] Failed to send SMS to ${phoneNumber}:`, error);
      return {
        success: false,
        messageId: `ERROR_${Date.now()}`,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  async sendTemplatedSMS(
    phoneNumber: string, 
    templateType: SMSTemplateType, 
    templateData: SMSTemplateData,
    ticketId?: string
  ): Promise<{
    success: boolean;
    messageId: string;
    timestamp: Date;
    message: string;
    error?: string;
  }> {
    try {
      const message = this.generateMessage(templateType, templateData);
      const result = await this.sendSMS(phoneNumber, message, ticketId);
      
      return {
        ...result,
        message,
      };
    } catch (error) {
      this.logger.error(`[SMS TEMPLATE ERROR] Template: ${templateType}, Error:`, error);
      return {
        success: false,
        messageId: `TEMPLATE_ERROR_${Date.now()}`,
        timestamp: new Date(),
        message: '',
        error: error.message,
      };
    }
  }

  generateMessage(templateType: SMSTemplateType, data: SMSTemplateData): string {
    const templateFunction = this.templates[templateType];
    if (!templateFunction) {
      throw new Error(`SMS template ${templateType} not found`);
    }
    return templateFunction(data);
  }

  getAllTemplateTypes(): SMSTemplateType[] {
    return Object.values(SMSTemplateType);
  }

  validatePhoneNumber(phoneNumber: string): boolean {
    // Basic phone number validation (Indian format)
    const phoneRegex = /^(\+91|91)?[6-9]\d{9}$/;
    return phoneRegex.test(phoneNumber.replace(/\s|-/g, ''));
  }

  formatPhoneNumber(phoneNumber: string): string {
    // Format phone number to standard format
    const cleaned = phoneNumber.replace(/\D/g, '');
    if (cleaned.startsWith('91') && cleaned.length === 12) {
      return `+${cleaned}`;
    } else if (cleaned.length === 10) {
      return `+91${cleaned}`;
    }
    return phoneNumber;
  }

  private async simulateNetworkDelay(): Promise<void> {
    // Simulate network delay (100-500ms)
    const delay = Math.floor(Math.random() * 400) + 100;
    return new Promise(resolve => setTimeout(resolve, delay));
  }
}
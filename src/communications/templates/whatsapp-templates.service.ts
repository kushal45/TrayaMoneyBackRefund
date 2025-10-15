import { Injectable } from '@nestjs/common';
import { WhatsAppTemplateType } from '../../common/enums';

export interface TemplateData {
  name?: string;
  ticketId?: string;
  tat?: string;
  slot?: string;
  amount?: number;
  reason?: string;
  bankDetailsLink?: string;
  doctorName?: string;
  supportNumber?: string;
  retryCount?: number;
  schedulingLink?: string;
  refundMethod?: string;
  processingTime?: string;
  trackingId?: string;
}

@Injectable()
export class WhatsAppTemplatesService {
  private templates: Record<
    WhatsAppTemplateType,
    (data: TemplateData) => string
  > = {
    [WhatsAppTemplateType.REFUND_REQUEST_RECEIVED]: (data: TemplateData) =>
      `*Refund Request Received*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `We have received your refund request for ticket *${data.ticketId}*.\n\n` +
      `Our medical team will review your case and get back to you within *24-48 hours*.\n\n` +
      `In the meantime, please ensure you are available at the scheduled time for a call from our doctor.\n\n` +
      `For any queries, contact our support at ${data.supportNumber || '+91-7777060333'}.\n\n` +
      `Thank you,\n*Team Traya*`,
    [WhatsAppTemplateType.TICKET_CREATED]: (data: TemplateData) =>
      `Hi ${data.name || 'Customer'},\n\n` +
      `We have logged ticket *${data.ticketId}* for your Money Back request.\n\n` +
      `*Details:*\n` +
      `• Doctor assigned for review\n` +
      `• TAT: ${data.tat || '24-48 hours'}\n` +
      `• Scheduled slot: ${data.slot || 'Will be communicated soon'}\n\n` +
      `You will receive a call from our doctor as scheduled. Please ensure you're available.\n\n` +
      `For any queries, contact our support at ${data.supportNumber || '+91-7777060333'}.\n\n` +
      `Thank you,\n*Team Traya*`,

    [WhatsAppTemplateType.CALL_REMINDER]: (data: TemplateData) =>
      `*Reminder from Traya*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `You will receive a call from our doctor *Dr. ${data.doctorName || 'Sharma'}* in *30 minutes* for ticket ${data.ticketId}.\n\n` +
      `Please ensure:\n` +
      `✓ You're available at ${data.slot || 'the scheduled time'}\n` +
      `✓ Good network connectivity\n` +
      `✓ Have your medical history ready\n\n` +
      `If you need to reschedule, please call us at ${data.supportNumber || '+91-7777060333'} immediately.\n\n` +
      `Thank you,\n*Team Traya*`,

    [WhatsAppTemplateType.CALL_MISSED_1]: (data: TemplateData) =>
      `📞 *Missed Call - Attempt 1*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `We tried calling you for ticket *${data.ticketId}* but couldn't connect.\n\n` +
      `*Next attempt*: We will try calling you again in *15 minutes*.\n\n` +
      `Please ensure:\n` +
      `• Your phone is reachable\n` +
      `• Good network connectivity\n\n` +
      `If you missed the call, please call us back at ${data.supportNumber || '+91-7777060333'} or reschedule using: ${data.schedulingLink || 'our support team'}\n\n` +
      `Thank you,\n*Team Traya*`,

    [WhatsAppTemplateType.CALL_MISSED_2]: (data: TemplateData) =>
      `📞 *Final Call Attempt*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `This was our *second attempt* to connect with you for ticket *${data.ticketId}*.\n\n` +
      `*Action Required:*\n` +
      `• Please call us immediately at ${data.supportNumber || '+91-7777060333'}\n` +
      `• Or reschedule your consultation slot\n` +
      `• Book new slot: ${data.schedulingLink || 'Contact our support team'}\n\n` +
      `*Note:* If we don't hear from you within 24 hours, your ticket may be closed due to non-availability.\n\n` +
      `We're here to help!\n*Team Traya*`,

    [WhatsAppTemplateType.REFUND_APPROVED]: (data: TemplateData) =>
      `*Great News!*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `Your refund request *${data.ticketId}* has been *APPROVED*! \n\n` +
      `*Refund Details:*\n` +
      `• Amount: ₹${data.amount || '0'}\n` +
      `• Method: ${data.refundMethod || 'Original payment method'}\n` +
      `• Processing time: ${data.processingTime || '5-7 business days'}\n` +
      `• Tracking ID: ${data.trackingId || 'Will be shared soon'}\n\n` +
      `${
        data.refundMethod === 'COD'
          ? `*For COD orders:* Please provide your bank details using this secure link: ${data.bankDetailsLink || 'Link will be shared separately'}\n\n`
          : '*Refund will be processed* to your original payment method.\n\n'
      }` +
      `Thank you for choosing Traya. We appreciate your trust! \n\n` +
      `*Team Traya*`,

    [WhatsAppTemplateType.REFUND_REJECTED]: (data: TemplateData) =>
      `📋 *Refund Request Update*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `We have carefully reviewed your refund request *${data.ticketId}*.\n\n` +
      `*Status:* Not approved for refund\n\n` +
      `*Reason:* ${data.reason || 'Based on our medical review, we found visible improvement in your hair condition'}\n\n` +
      `*Our Recommendation:*\n` +
      `• Continue your current treatment plan\n` +
      `• Follow up with your assigned hair coach\n` +
      `• Monitor progress for another month\n\n` +
      `If you have concerns, please contact our support team at ${data.supportNumber || '+91-7777060333'}.\n\n` +
      `We're committed to your hair care journey! 🌱\n*Team Traya*`,

    [WhatsAppTemplateType.BANK_DETAILS_REQUEST]: (data: TemplateData) =>
      ` *Bank Details Required*\n\n` +
      `Hi ${data.name || 'Customer'},\n\n` +
      `Your refund for ticket *${data.ticketId}* has been approved! \n\n` +
      ` *Approved Amount:* ₹${data.amount || '0'}\n\n` +
      `Since your orders were placed via *Cash on Delivery (COD)*, we need your bank details to process the refund.\n\n` +
      ` *Secure Link:* ${data.bankDetailsLink || 'Please contact support'}\n\n` +
      `*Required Information:*\n` +
      `• Account holder name\n` +
      `• Account number\n` +
      `• IFSC code\n` +
      `• Bank name & branch\n\n` +
      `*Complete within 7 days* to avoid any processing delays.\n\n` +
      `For assistance, call ${data.supportNumber || '+91-7777060333'}\n\n` +
      `*Team Traya*`,
  };

  getTemplate(templateType: WhatsAppTemplateType, data: TemplateData): string {
    const templateFunction = this.templates[templateType];
    if (!templateFunction) {
      throw new Error(`Template ${templateType} not found`);
    }
    return templateFunction(data);
  }

  getAllTemplateTypes(): WhatsAppTemplateType[] {
    return Object.values(WhatsAppTemplateType);
  }

  validateTemplateData(
    templateType: WhatsAppTemplateType,
    data: TemplateData,
  ): boolean {
    // Basic validation - can be extended based on specific requirements
    switch (templateType) {
      case WhatsAppTemplateType.REFUND_REQUEST_RECEIVED:
        return !!(data.ticketId && data.name);
      case WhatsAppTemplateType.TICKET_CREATED:
        return !!(data.ticketId && data.name);
      case WhatsAppTemplateType.CALL_REMINDER:
        return !!(data.ticketId && data.name);
      case WhatsAppTemplateType.REFUND_APPROVED:
        return !!(data.ticketId && data.name && data.amount);
      case WhatsAppTemplateType.REFUND_REJECTED:
        return !!(data.ticketId && data.name && data.reason);
      case WhatsAppTemplateType.BANK_DETAILS_REQUEST:
        return !!(data.ticketId && data.name && data.amount);
      default:
        return !!(data.ticketId && data.name);
    }
  }
}

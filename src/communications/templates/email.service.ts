import { Injectable, Logger } from '@nestjs/common';

export interface EmailTemplateData {
  name?: string;
  ticketId?: string;
  amount?: number;
  reason?: string;
  supportEmail?: string;
  supportNumber?: string;
  refundTrackingId?: string;
  bankDetailsLink?: string;
  doctorName?: string;
  appointmentTime?: string;
  refundMethod?: string;
  processingTime?: string;
  orderNumbers?: string[];
}

export enum EmailTemplateType {
  REFUND_APPROVED = 'REFUND_APPROVED',
  REFUND_REJECTED = 'REFUND_REJECTED',
  BANK_DETAILS_REQUEST = 'BANK_DETAILS_REQUEST',
  TICKET_CONFIRMATION = 'TICKET_CONFIRMATION',
  APPOINTMENT_CONFIRMATION = 'APPOINTMENT_CONFIRMATION',
  REFUND_PROCESSED = 'REFUND_PROCESSED',
}

interface EmailTemplate {
  subject: (data: EmailTemplateData) => string;
  textContent: (data: EmailTemplateData) => string;
  htmlContent: (data: EmailTemplateData) => string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private templates: Record<EmailTemplateType, EmailTemplate> = {
    [EmailTemplateType.REFUND_APPROVED]: {
      subject: (data: EmailTemplateData) =>
        `Refund Approved - Ticket ${data.ticketId} | Traya`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

Great news! Your refund request has been approved.

Ticket Details:
- Ticket ID: ${data.ticketId}
- Approved Amount: ₹${data.amount}
- Processing Method: ${data.refundMethod || 'Original payment method'}
- Expected Timeline: ${data.processingTime || '5-7 business days'}
- Tracking ID: ${data.refundTrackingId || 'Will be shared separately'}

${
  data.refundMethod === 'COD'
    ? `Since your orders were COD, please provide bank details using this link: ${data.bankDetailsLink}`
    : 'The refund will be processed to your original payment method.'
}

Thank you for choosing Traya for your hair care journey.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .details { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid #4CAF50; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
        .button { background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>🎉 Refund Approved!</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            <p>We're pleased to inform you that your refund request has been <strong>approved</strong>!</p>
            
            <div class="details">
                <h3>Refund Details:</h3>
                <p><strong>Ticket ID:</strong> ${data.ticketId}</p>
                <p><strong>Approved Amount:</strong> ₹${data.amount}</p>
                <p><strong>Processing Method:</strong> ${data.refundMethod || 'Original payment method'}</p>
                <p><strong>Expected Timeline:</strong> ${data.processingTime || '5-7 business days'}</p>
                <p><strong>Tracking ID:</strong> ${data.refundTrackingId || 'Will be shared separately'}</p>
            </div>
            
            ${
              data.refundMethod === 'COD'
                ? `<p><strong>Action Required:</strong> Since your orders were COD, please provide your bank details using the secure link below:</p>
               <p><a href="${data.bankDetailsLink}" class="button">Provide Bank Details</a></p>`
                : '<p>The refund will be processed to your original payment method.</p>'
            }
            
            <p>Thank you for choosing Traya for your hair care journey.</p>
        </div>
        <div class="footer">
            <p>Best regards,<br><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },

    [EmailTemplateType.REFUND_REJECTED]: {
      subject: (data: EmailTemplateData) =>
        `Refund Request Update - Ticket ${data.ticketId} | Traya`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

We have carefully reviewed your refund request for ticket ${data.ticketId}.

After thorough evaluation, we regret to inform you that your refund request could not be approved.

Reason: ${data.reason || 'Based on our medical review, visible improvement was observed in your hair condition'}

Our Recommendation:
- Continue your current treatment plan
- Follow up with your assigned hair coach
- Monitor progress for another month
- Consider our ongoing support programs

If you have any concerns or would like to discuss this decision, please don't hesitate to contact our support team.

We remain committed to your hair care journey and are here to help you achieve the best results.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #ff6b6b; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .details { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid #ff6b6b; }
        .recommendations { background-color: #e8f5e8; padding: 15px; margin: 15px 0; border-radius: 5px; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>📋 Refund Request Update</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            <p>We have carefully reviewed your refund request for ticket <strong>${data.ticketId}</strong>.</p>
            
            <div class="details">
                <h3>Review Decision:</h3>
                <p>After thorough evaluation, we regret to inform you that your refund request could not be approved.</p>
                <p><strong>Reason:</strong> ${data.reason || 'Based on our medical review, visible improvement was observed in your hair condition'}</p>
            </div>
            
            <div class="recommendations">
                <h3>💡 Our Recommendations:</h3>
                <ul>
                    <li>Continue your current treatment plan</li>
                    <li>Follow up with your assigned hair coach</li>
                    <li>Monitor progress for another month</li>
                    <li>Consider our ongoing support programs</li>
                </ul>
            </div>
            
            <p>If you have any concerns or would like to discuss this decision, please don't hesitate to contact our support team.</p>
            <p>We remain committed to your hair care journey and are here to help you achieve the best results. 🌱</p>
        </div>
        <div class="footer">
            <p>Best regards,<br><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },

    [EmailTemplateType.BANK_DETAILS_REQUEST]: {
      subject: (data: EmailTemplateData) =>
        `Bank Details Required - Refund Approved ${data.ticketId} | Traya`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

Great news! Your refund for ticket ${data.ticketId} has been approved.

Approved Amount: ₹${data.amount}

Since your orders were placed via Cash on Delivery (COD), we need your bank account details to process the refund.

Please provide the following information using our secure link:
${data.bankDetailsLink || 'Please contact support'}

Required Information:
- Account holder name (as per bank records)
- Account number
- IFSC code
- Bank name and branch

Important Notes:
- Complete this process within 7 days to avoid processing delays
- Ensure all details are accurate to prevent refund delays
- This is a secure, encrypted form for your safety

Processing Timeline: Once details are submitted, expect refund within 5-7 business days.

For any assistance, contact our support team.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #2196F3; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .amount { background-color: #4CAF50; color: white; padding: 15px; text-align: center; font-size: 20px; margin: 15px 0; border-radius: 5px; }
        .requirements { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid #2196F3; }
        .button { background-color: #2196F3; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; }
        .warning { background-color: #fff3cd; padding: 15px; margin: 15px 0; border-left: 4px solid #ffc107; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>🏦 Bank Details Required</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            <p>Great news! Your refund for ticket <strong>${data.ticketId}</strong> has been approved! 🎉</p>
            
            <div class="amount">
                💰 Approved Amount: ₹${data.amount}
            </div>
            
            <p>Since your orders were placed via <strong>Cash on Delivery (COD)</strong>, we need your bank account details to process the refund.</p>
            
            <div style="text-align: center; margin: 25px 0;">
                <a href="${data.bankDetailsLink || '#'}" class="button">🔒 Provide Bank Details Securely</a>
            </div>
            
            <div class="requirements">
                <h3>Required Information:</h3>
                <ul>
                    <li>Account holder name (as per bank records)</li>
                    <li>Account number</li>
                    <li>IFSC code</li>
                    <li>Bank name and branch</li>
                </ul>
            </div>
            
            <div class="warning">
                <h3>⚠️ Important Notes:</h3>
                <ul>
                    <li><strong>Complete within 7 days</strong> to avoid processing delays</li>
                    <li>Ensure all details are accurate to prevent refund delays</li>
                    <li>This is a secure, encrypted form for your safety</li>
                </ul>
            </div>
            
            <p><strong>Processing Timeline:</strong> Once details are submitted, expect refund within 5-7 business days.</p>
        </div>
        <div class="footer">
            <p>For any assistance, contact our support team</p>
            <p><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },

    [EmailTemplateType.TICKET_CONFIRMATION]: {
      subject: (data: EmailTemplateData) =>
        `Money Back  Received-Ticket ${data.ticketId}`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

Thank you for reaching out to us regarding your money-back request.

Your ticket has been successfully created:

Ticket ID: ${data.ticketId}
Status: Under Review
Assigned to: Medical Team
Expected Response: 24-48 hours

Next Steps:
1. Our doctor will review your case and treatment history
2. You will receive a call from our medical team for consultation
3. Based on the consultation, a decision will be made regarding your refund eligibility

Please ensure you are available for the consultation call. We will send you a reminder before the call.

If you have any immediate questions, feel free to contact our support team.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #673AB7; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .ticket-info { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid #673AB7; }
        .steps { background-color: #e8f5e8; padding: 15px; margin: 15px 0; border-radius: 5px; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>📋 Money Back Request Received</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            <p>Thank you for reaching out to us regarding your money-back request.</p>
            
            <div class="ticket-info">
                <h3>Your Ticket Details:</h3>
                <p><strong>Ticket ID:</strong> ${data.ticketId}</p>
                <p><strong>Status:</strong> Under Review</p>
                <p><strong>Assigned to:</strong> Medical Team</p>
                <p><strong>Expected Response:</strong> 24-48 hours</p>
            </div>
            
            <div class="steps">
                <h3>📋 Next Steps:</h3>
                <ol>
                    <li>Our doctor will review your case and treatment history</li>
                    <li>You will receive a call from our medical team for consultation</li>
                    <li>Based on the consultation, a decision will be made regarding your refund eligibility</li>
                </ol>
            </div>
            
            <p><strong>Important:</strong> Please ensure you are available for the consultation call. We will send you a reminder before the call.</p>
            <p>If you have any immediate questions, feel free to contact our support team.</p>
        </div>
        <div class="footer">
            <p>Best regards,<br><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },

    [EmailTemplateType.APPOINTMENT_CONFIRMATION]: {
      subject: (data: EmailTemplateData) =>
        `Doctor Consultation Scheduled - ${data.appointmentTime} | Ticket ${data.ticketId}`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

Your doctor consultation has been scheduled for your money-back request.

Appointment Details:
- Ticket ID: ${data.ticketId}
- Doctor: Dr. ${data.doctorName || 'Sharma'}
- Date & Time: ${data.appointmentTime}
- Duration: 15-20 minutes
- Type: Phone consultation

Please ensure:
✓ You are available at the scheduled time
✓ Good network connectivity for clear communication
✓ Have your order history and medical records ready
✓ Prepare any questions about your treatment

You will receive a reminder call 30 minutes before the appointment.

To reschedule (if needed), contact us at least 2 hours in advance.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #FF9800; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .appointment { background-color: white; padding: 20px; margin: 15px 0; border-left: 4px solid #FF9800; text-align: center; }
        .checklist { background-color: #e8f5e8; padding: 15px; margin: 15px 0; border-radius: 5px; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>📅 Doctor Consultation Scheduled</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            <p>Your doctor consultation has been scheduled for your money-back request.</p>
            
            <div class="appointment">
                <h3>🩺 Appointment Details:</h3>
                <p><strong>Ticket ID:</strong> ${data.ticketId}</p>
                <p><strong>Doctor:</strong> Dr. ${data.doctorName || 'Sharma'}</p>
                <p><strong>Date & Time:</strong> ${data.appointmentTime}</p>
                <p><strong>Duration:</strong> 15-20 minutes</p>
                <p><strong>Type:</strong> Phone consultation</p>
            </div>
            
            <div class="checklist">
                <h3>📋 Please Ensure:</h3>
                <ul>
                    <li>✓ You are available at the scheduled time</li>
                    <li>✓ Good network connectivity for clear communication</li>
                    <li>✓ Have your order history and medical records ready</li>
                    <li>✓ Prepare any questions about your treatment</li>
                </ul>
            </div>
            
            <p><strong>Reminder:</strong> You will receive a reminder call 30 minutes before the appointment.</p>
            <p><em>To reschedule (if needed), contact us at least 2 hours in advance.</em></p>
        </div>
        <div class="footer">
            <p>Best regards,<br><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },

    [EmailTemplateType.REFUND_PROCESSED]: {
      subject: (data: EmailTemplateData) =>
        `Refund Processed Successfully - ₹${data.amount} | Ticket ${data.ticketId}`,

      textContent: (data: EmailTemplateData) => `
Dear ${data.name || 'Customer'},

Great news! Your refund has been successfully processed.

Transaction Details:
- Ticket ID: ${data.ticketId}
- Refund Amount: ₹${data.amount}
- Processing Date: ${new Date().toLocaleDateString()}
- Method: ${data.refundMethod || 'Bank transfer'}
- Tracking ID: ${data.refundTrackingId}

The amount will reflect in your account within ${data.processingTime || '2-3 business days'} depending on your bank's processing time.

If you don't see the refund in your account after the expected timeline, please contact us with the tracking ID mentioned above.

Thank you for your patience throughout this process. We appreciate your trust in Traya.

Best regards,
Team Traya
${data.supportEmail || 'support@traya.health'}
${data.supportNumber || '+91-7777060333'}
      `,

      htmlContent: (data: EmailTemplateData) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .transaction { background-color: white; padding: 20px; margin: 15px 0; border-left: 4px solid #4CAF50; }
        .success { background-color: #d4edda; color: #155724; padding: 15px; border-radius: 5px; margin: 15px 0; }
        .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>✅ Refund Processed Successfully</h2>
        </div>
        <div class="content">
            <p>Dear <strong>${data.name || 'Customer'}</strong>,</p>
            
            <div class="success">
                <h3>🎉 Great news! Your refund has been successfully processed.</h3>
            </div>
            
            <div class="transaction">
                <h3>💰 Transaction Details:</h3>
                <p><strong>Ticket ID:</strong> ${data.ticketId}</p>
                <p><strong>Refund Amount:</strong> ₹${data.amount}</p>
                <p><strong>Processing Date:</strong> ${new Date().toLocaleDateString()}</p>
                <p><strong>Method:</strong> ${data.refundMethod || 'Bank transfer'}</p>
                <p><strong>Tracking ID:</strong> ${data.refundTrackingId}</p>
            </div>
            
            <p>The amount will reflect in your account within <strong>${data.processingTime || '2-3 business days'}</strong> depending on your bank's processing time.</p>
            
            <p>If you don't see the refund in your account after the expected timeline, please contact us with the tracking ID mentioned above.</p>
            
            <p>Thank you for your patience throughout this process. We appreciate your trust in Traya. 🙏</p>
        </div>
        <div class="footer">
            <p>Best regards,<br><strong>Team Traya</strong></p>
            <p>${data.supportEmail || 'support@traya.health'} | ${data.supportNumber || '+91-7777060333'}</p>
        </div>
    </div>
</body>
</html>
      `,
    },
  };

  async sendEmail(
    to: string,
    subject: string,
    textContent: string,
    htmlContent?: string,
    ticketId?: string,
  ): Promise<{
    success: boolean;
    messageId: string;
    timestamp: Date;
    error?: string;
  }> {
    try {
      // Simulate email sending delay
      await this.simulateNetworkDelay();

      // Generate mock message ID
      const messageId = `EMAIL_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Log the email (simulating actual email service)
      this.logger.log(`[EMAIL SENT] To: ${to}`);
      this.logger.log(`[Subject: ${subject}]`);
      this.logger.log(`[Message ID: ${messageId}]`);
      this.logger.log(`[Text Content Length: ${textContent.length} chars]`);
      if (htmlContent) {
        this.logger.log(`[HTML Content Length: ${htmlContent.length} chars]`);
      }

      if (ticketId) {
        this.logger.log(`[Ticket ID: ${ticketId}]`);
      }

      // Simulate occasional failures (3% failure rate)
      if (Math.random() < 0.03) {
        const error = 'SMTP server timeout or invalid email address';
        this.logger.error(`[EMAIL FAILED] To: ${to}, Error: ${error}`);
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
      this.logger.error(`[EMAIL ERROR] Failed to send email to ${to}:`, error);
      return {
        success: false,
        messageId: `ERROR_${Date.now()}`,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  async sendTemplatedEmail(
    to: string,
    templateType: EmailTemplateType,
    templateData: EmailTemplateData,
    ticketId?: string,
  ): Promise<{
    success: boolean;
    messageId: string;
    timestamp: Date;
    subject: string;
    error?: string;
  }> {
    try {
      const template = this.templates[templateType];
      if (!template) {
        throw new Error(`Email template ${templateType} not found`);
      }

      const subject = template.subject(templateData);
      const textContent = template.textContent(templateData);
      const htmlContent = template.htmlContent(templateData);

      const result = await this.sendEmail(
        to,
        subject,
        textContent,
        htmlContent,
        ticketId,
      );

      return {
        ...result,
        subject,
      };
    } catch (error) {
      this.logger.error(
        `[EMAIL TEMPLATE ERROR] Template: ${templateType}, Error:`,
        error,
      );
      return {
        success: false,
        messageId: `TEMPLATE_ERROR_${Date.now()}`,
        timestamp: new Date(),
        subject: '',
        error: error.message,
      };
    }
  }

  getAllTemplateTypes(): EmailTemplateType[] {
    return Object.values(EmailTemplateType);
  }

  validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private async simulateNetworkDelay(): Promise<void> {
    // Simulate network delay (200-800ms for email)
    const delay = Math.floor(Math.random() * 600) + 200;
    return new Promise((resolve) => setTimeout(resolve, delay));
  }
}

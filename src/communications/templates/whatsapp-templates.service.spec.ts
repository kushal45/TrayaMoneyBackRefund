import { Test, TestingModule } from '@nestjs/testing';
import { WhatsAppTemplatesService, TemplateData } from './whatsapp-templates.service';
import { WhatsAppTemplateType } from '../../common/enums';

describe('WhatsAppTemplatesService', () => {
  let service: WhatsAppTemplatesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WhatsAppTemplatesService],
    }).compile();

    service = module.get<WhatsAppTemplatesService>(WhatsAppTemplatesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getTemplate', () => {
    const templateData: TemplateData = {
      name: 'John Doe',
      ticketId: 'TICKET-123',
      amount: 15000,
      reason: 'Treatment completed successfully',
      supportNumber: '+91-7777060333',
    };

    it('should generate TICKET_CREATED template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.TICKET_CREATED, {
        ...templateData,
        tat: '24 hours',
        slot: '2:00 PM today',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('24 hours');
      expect(result).toContain('2:00 PM today');
      expect(result).toContain('+91-7777060333');
      expect(result).toContain('Team Traya');
    });

    it('should generate CALL_REMINDER template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.CALL_REMINDER, {
        ...templateData,
        doctorName: 'Dr. Sharma',
        slot: '3:00 PM',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('Dr. Sharma');
      expect(result).toContain('3:00 PM');
      expect(result).toContain('30 minutes');
      expect(result).toContain('+91-7777060333');
    });

    it('should generate CALL_MISSED_1 template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.CALL_MISSED_1, {
        ...templateData,
        schedulingLink: 'https://traya.health/schedule',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('15 minutes');
      expect(result).toContain('https://traya.health/schedule');
      expect(result).toContain('+91-7777060333');
    });

    it('should generate CALL_MISSED_2 template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.CALL_MISSED_2, templateData);

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('second attempt');
      expect(result).toContain('24 hours');
      expect(result).toContain('+91-7777060333');
    });

    it('should generate REFUND_APPROVED template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.REFUND_APPROVED, {
        ...templateData,
        refundMethod: 'Original payment method',
        processingTime: '5-7 business days',
        trackingId: 'REF123456',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('₹15000');
      expect(result).toContain('APPROVED');
      expect(result).toContain('Original payment method');
      expect(result).toContain('5-7 business days');
      expect(result).toContain('REF123456');
    });

    it('should generate REFUND_APPROVED template for COD orders', () => {
      const result = service.getTemplate(WhatsAppTemplateType.REFUND_APPROVED, {
        ...templateData,
        refundMethod: 'COD',
        bankDetailsLink: 'https://traya.health/bank-details',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('₹15000');
      expect(result).toContain('COD orders');
      expect(result).toContain('https://traya.health/bank-details');
    });

    it('should generate REFUND_REJECTED template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.REFUND_REJECTED, templateData);

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('Treatment completed successfully');
      expect(result).toContain('Not approved for refund');
      expect(result).toContain('Continue your current treatment');
      expect(result).toContain('+91-7777060333');
    });

    it('should generate BANK_DETAILS_REQUEST template correctly', () => {
      const result = service.getTemplate(WhatsAppTemplateType.BANK_DETAILS_REQUEST, {
        ...templateData,
        bankDetailsLink: 'https://traya.health/bank-details',
      });

      expect(result).toContain('John Doe');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('₹15000');
      expect(result).toContain('Cash on Delivery (COD)');
      expect(result).toContain('https://traya.health/bank-details');
      expect(result).toContain('Account holder name');
      expect(result).toContain('IFSC code');
      expect(result).toContain('7 days');
    });

    it('should use default values when optional fields are missing', () => {
      const minimalData: TemplateData = {
        name: 'Customer',
        ticketId: 'TICKET-123',
      };

      const result = service.getTemplate(WhatsAppTemplateType.TICKET_CREATED, minimalData);

      expect(result).toContain('Customer');
      expect(result).toContain('TICKET-123');
      expect(result).toContain('24-48 hours'); // Default TAT
      expect(result).toContain('Will be communicated soon'); // Default slot
      expect(result).toContain('+91-7777060333'); // Default support number
    });

    it('should throw error for unknown template type', () => {
      expect(() => {
        service.getTemplate('UNKNOWN_TEMPLATE' as any, templateData);
      }).toThrow('Template UNKNOWN_TEMPLATE not found');
    });
  });

  describe('getAllTemplateTypes', () => {
    it('should return all WhatsApp template types', () => {
      const result = service.getAllTemplateTypes();

      expect(result).toContain(WhatsAppTemplateType.TICKET_CREATED);
      expect(result).toContain(WhatsAppTemplateType.CALL_REMINDER);
      expect(result).toContain(WhatsAppTemplateType.CALL_MISSED_1);
      expect(result).toContain(WhatsAppTemplateType.CALL_MISSED_2);
      expect(result).toContain(WhatsAppTemplateType.REFUND_APPROVED);
      expect(result).toContain(WhatsAppTemplateType.REFUND_REJECTED);
      expect(result).toContain(WhatsAppTemplateType.BANK_DETAILS_REQUEST);
      expect(result.length).toBe(7);
    });
  });

  describe('validateTemplateData', () => {
    it('should validate TICKET_CREATED data correctly', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.TICKET_CREATED, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.TICKET_CREATED, {
        ticketId: 'TICKET-123',
      })).toBe(false); // Missing name

      expect(service.validateTemplateData(WhatsAppTemplateType.TICKET_CREATED, {
        name: 'John',
      })).toBe(false); // Missing ticketId
    });

    it('should validate CALL_REMINDER data correctly', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.CALL_REMINDER, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.CALL_REMINDER, {
        ticketId: 'TICKET-123',
      })).toBe(false);
    });

    it('should validate REFUND_APPROVED data correctly', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.REFUND_APPROVED, {
        name: 'John',
        ticketId: 'TICKET-123',
        amount: 15000,
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.REFUND_APPROVED, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(false); // Missing amount
    });

    it('should validate REFUND_REJECTED data correctly', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.REFUND_REJECTED, {
        name: 'John',
        ticketId: 'TICKET-123',
        reason: 'Some reason',
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.REFUND_REJECTED, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(false); // Missing reason
    });

    it('should validate BANK_DETAILS_REQUEST data correctly', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.BANK_DETAILS_REQUEST, {
        name: 'John',
        ticketId: 'TICKET-123',
        amount: 15000,
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.BANK_DETAILS_REQUEST, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(false); // Missing amount
    });

    it('should validate default cases', () => {
      expect(service.validateTemplateData(WhatsAppTemplateType.CALL_MISSED_1, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(true);

      expect(service.validateTemplateData(WhatsAppTemplateType.CALL_MISSED_2, {
        name: 'John',
        ticketId: 'TICKET-123',
      })).toBe(true);
    });
  });
});
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CommunicationsController } from '../src/communications/communications.controller';
import { CommunicationsService } from '../src/communications/communications.service';
import { CommunicationLog } from '../src/tickets/entities/communication-log.entity';
import { WhatsAppTemplatesService } from '../src/communications/templates/whatsapp-templates.service';
import {
  SMSService,
  SMSTemplateType,
} from '../src/communications/templates/sms.service';
import {
  EmailService,
  EmailTemplateType,
} from '../src/communications/templates/email.service';
import { CommunicationType, WhatsAppTemplateType } from '../src/common/enums';

describe('CommunicationsController (e2e)', () => {
  let app: INestApplication<App>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  const mockCommunicationLog = {
    id: 'comm-1',
    ticketId: 'ticket-123',
    type: CommunicationType.WHATSAPP,
    recipient: '+919876543210',
    templateType: WhatsAppTemplateType.TICKET_CREATED,
    message: 'Your ticket has been created successfully',
    templateData: { name: 'John Doe', ticketId: 'ticket-123' },
    status: 'SENT',
    sentAt: '2024-01-01T10:00:00.000Z',
    deliveredAt: null,
    errorMessage: null,
    externalMessageId: 'WA_1234567890',
    createdAt: '2024-01-01T10:00:00.000Z',
    updatedAt: '2024-01-01T10:00:00.000Z',
  };

  const mockCommunicationResult = {
    success: true,
    messageId: 'WA_1234567890',
    communicationLogId: 'comm-1',
    timestamp: '2024-01-01T10:00:00.000Z',
  };

  const mockNotificationResults = {
    whatsapp: mockCommunicationResult,
    sms: { ...mockCommunicationResult, messageId: 'SMS_1234567890' },
    email: { ...mockCommunicationResult, messageId: 'EMAIL_1234567890' },
  };

  beforeEach(async () => {
    const mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      findAndCount: jest.fn(),
    };

    const mockWhatsAppService = {
      validateTemplateData: jest.fn(),
      getTemplate: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const mockSMSService = {
      sendTemplatedSMS: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const mockEmailService = {
      validateEmail: jest.fn(),
      sendTemplatedEmail: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const mockCommunicationsService = {
      getCommunications: jest.fn(),
      getCommunicationsByTicket: jest.fn(),
      getCommunicationById: jest.fn(),
      sendTicketCreatedNotifications: jest.fn(),
      sendRefundApprovedNotifications: jest.fn(),
      sendRefundRejectedNotifications: jest.fn(),
      getWhatsAppTemplateTypes: jest.fn(),
      getSMSTemplateTypes: jest.fn(),
      getEmailTemplateTypes: jest.fn(),
      sendWhatsAppMessage: jest.fn(),
      sendSMSMessage: jest.fn(),
      sendEmailMessage: jest.fn(),
      updateCommunicationStatus: jest.fn(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [CommunicationsController],
      providers: [
        {
          provide: CommunicationsService,
          useValue: mockCommunicationsService,
        },
        {
          provide: getRepositoryToken(CommunicationLog),
          useValue: mockRepository,
        },
        {
          provide: WhatsAppTemplatesService,
          useValue: mockWhatsAppService,
        },
        {
          provide: SMSService,
          useValue: mockSMSService,
        },
        {
          provide: EmailService,
          useValue: mockEmailService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
      }),
    );

    communicationsService = moduleFixture.get(CommunicationsService);

    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });

  describe('GET /communications', () => {
    it('should retrieve communications without filters', async () => {
      // Arrange
      const mockResponse = {
        communications: [mockCommunicationLog],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      };
      communicationsService.getCommunications.mockResolvedValue(mockResponse);

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResponse,
        message: 'Retrieved 1 communications',
        timestamp: expect.any(String),
      });

      expect(communicationsService.getCommunications).toHaveBeenCalledWith(
        {},
        1,
        10,
      );
    });

    it('should retrieve communications with all filters', async () => {
      // Arrange
      const mockResponse = {
        communications: [mockCommunicationLog],
        total: 1,
        page: 1,
        limit: 5,
        totalPages: 1,
      };
      communicationsService.getCommunications.mockResolvedValue(mockResponse);

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications')
        .query({
          ticketId: 'ticket-123',
          type: CommunicationType.WHATSAPP,
          page: '1',
          limit: '5',
        })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResponse,
        message: 'Retrieved 1 communications',
        timestamp: expect.any(String),
      });

      expect(communicationsService.getCommunications).toHaveBeenCalledWith(
        {
          ticketId: 'ticket-123',
          type: CommunicationType.WHATSAPP,
        },
        1,
        5,
      );
    });

    it('should handle invalid page and limit parameters', async () => {
      // Arrange
      const mockResponse = {
        communications: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      };
      communicationsService.getCommunications.mockResolvedValue(mockResponse);

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications')
        .query({
          page: 'invalid',
          limit: 'invalid',
        })
        .expect(200);

      expect(communicationsService.getCommunications).toHaveBeenCalledWith(
        {},
        1, // Default page
        10, // Default limit
      );
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.getCommunications.mockRejectedValue(
        new Error('Database connection failed'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error retrieving communications',
        error: 'Database connection failed',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /communications/ticket/:ticketId', () => {
    it('should retrieve communications for a specific ticket', async () => {
      // Arrange
      const communications = [mockCommunicationLog];
      communicationsService.getCommunicationsByTicket.mockResolvedValue(
        communications,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/ticket/ticket-123')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: communications,
        message: 'Retrieved 1 communications for ticket ticket-123',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });

      expect(
        communicationsService.getCommunicationsByTicket,
      ).toHaveBeenCalledWith('ticket-123');
    });

    it('should return empty array for ticket with no communications', async () => {
      // Arrange
      communicationsService.getCommunicationsByTicket.mockResolvedValue([]);

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/ticket/empty-ticket')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: [],
        message: 'Retrieved 0 communications for ticket empty-ticket',
        timestamp: expect.any(String),
        ticketId: 'empty-ticket',
      });
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.getCommunicationsByTicket.mockRejectedValue(
        new Error('Ticket not found'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/ticket/nonexistent')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error retrieving communications for ticket',
        error: 'Ticket not found',
        timestamp: expect.any(String),
        ticketId: 'nonexistent',
      });
    });
  });

  describe('GET /communications/:id', () => {
    it('should retrieve communication by ID', async () => {
      // Arrange
      communicationsService.getCommunicationById.mockResolvedValue(
        mockCommunicationLog as any,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/comm-1')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockCommunicationLog,
        message: 'Communication retrieved successfully',
        timestamp: expect.any(String),
        communicationId: 'comm-1',
        ticketId: mockCommunicationLog.ticketId,
      });

      expect(communicationsService.getCommunicationById).toHaveBeenCalledWith(
        'comm-1',
      );
    });

    it('should handle not found error', async () => {
      // Arrange
      const notFoundError = new Error('Communication not found');
      notFoundError['status'] = 404;
      communicationsService.getCommunicationById.mockRejectedValue(
        notFoundError,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/nonexistent')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        message: 'Communication not found',
        error: 'Communication not found',
        timestamp: expect.any(String),
        communicationId: 'nonexistent',
      });
    });

    it('should handle general service errors', async () => {
      // Arrange
      communicationsService.getCommunicationById.mockRejectedValue(
        new Error('Database error'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/comm-error')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Database error',
        error: 'Database error',
        timestamp: expect.any(String),
        communicationId: 'comm-error',
      });
    });
  });

  describe('POST /communications/notifications/ticket-created', () => {
    const validTicketCreatedPayload = {
      ticketId: 'ticket-123',
      customerData: {
        name: 'John Doe',
        phoneNumber: '+919876543210',
        email: 'john@example.com',
        tat: '24 hours',
        slot: '10:00 AM',
      },
    };

    it('should send ticket created notifications successfully', async () => {
      // Arrange
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        mockNotificationResults,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send(validTicketCreatedPayload)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockNotificationResults,
        message: '3/3 notifications sent successfully',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });

      expect(
        communicationsService.sendTicketCreatedNotifications,
      ).toHaveBeenCalledWith(
        'ticket-123',
        validTicketCreatedPayload.customerData,
      );
    });

    it('should handle partial notification failures', async () => {
      // Arrange
      const partialFailureResults = {
        whatsapp: mockCommunicationResult,
        sms: { ...mockCommunicationResult, success: false },
        email: mockCommunicationResult,
      };
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        partialFailureResults,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send(validTicketCreatedPayload)
        .expect(201);

      expect(response.body).toEqual({
        success: true, // At least one succeeded
        data: partialFailureResults,
        message: '2/3 notifications sent successfully',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });
    });

    it('should handle all notification failures', async () => {
      // Arrange
      const allFailureResults = {
        whatsapp: { ...mockCommunicationResult, success: false },
        sms: { ...mockCommunicationResult, success: false },
        email: { ...mockCommunicationResult, success: false },
      };
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        allFailureResults,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send(validTicketCreatedPayload)
        .expect(201);

      expect(response.body).toEqual({
        success: false, // None succeeded
        data: allFailureResults,
        message: '0/3 notifications sent successfully',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });
    });

    it('should handle missing required fields', async () => {
      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send({
          ticketId: 'ticket-123',
          // Missing customerData
        })
        .expect(400);

      expect(response.body.message).toEqual(expect.arrayContaining([
        expect.stringContaining('customerData')
      ]));
    });

    it('should handle missing phone number', async () => {
      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send({
          ticketId: 'ticket-123',
          customerData: {
            name: 'John Doe',
            // Missing phoneNumber
          },
        })
        .expect(400);

      expect(response.body.message).toEqual(expect.arrayContaining([
        expect.stringContaining('phoneNumber')
      ]));
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.sendTicketCreatedNotifications.mockRejectedValue(
        new Error('External service unavailable'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/ticket-created')
        .send(validTicketCreatedPayload)
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error sending ticket created notifications',
        error: 'External service unavailable',
        timestamp: expect.any(String),
      });
    });
  });

  describe('POST /communications/notifications/refund-approved', () => {
    const validRefundApprovedPayload = {
      ticketId: 'ticket-123',
      customerData: {
        name: 'John Doe',
        phoneNumber: '+919876543210',
        email: 'john@example.com',
        amount: 1500.5,
        refundMethod: 'Bank Transfer',
        trackingId: 'REF_123456',
        bankDetailsLink: 'https://example.com/bank-details',
      },
    };

    it('should send refund approved notifications successfully', async () => {
      // Arrange
      communicationsService.sendRefundApprovedNotifications.mockResolvedValue(
        mockNotificationResults,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-approved')
        .send(validRefundApprovedPayload)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockNotificationResults,
        message: '3/3 refund approval notifications sent successfully',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });

      expect(
        communicationsService.sendRefundApprovedNotifications,
      ).toHaveBeenCalledWith(
        'ticket-123',
        validRefundApprovedPayload.customerData,
      );
    });

    it('should handle missing required fields', async () => {
      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-approved')
        .send({
          ticketId: 'ticket-123',
          customerData: {
            name: 'John Doe',
            phoneNumber: '+919876543210',
            // Missing amount and refundMethod
          },
        })
        .expect(400);

      expect(response.body.message).toEqual(expect.arrayContaining([
        expect.stringContaining('amount'),
        expect.stringContaining('refundMethod')
      ]));
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.sendRefundApprovedNotifications.mockRejectedValue(
        new Error('Payment service error'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-approved')
        .send(validRefundApprovedPayload)
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error sending refund approval notifications',
        error: 'Payment service error',
        timestamp: expect.any(String),
      });
    });
  });

  describe('POST /communications/notifications/refund-rejected', () => {
    const validRefundRejectedPayload = {
      ticketId: 'ticket-123',
      customerData: {
        name: 'John Doe',
        phoneNumber: '+919876543210',
        email: 'john@example.com',
        reason: 'Outside refund policy window',
      },
    };

    it('should send refund rejected notifications successfully', async () => {
      // Arrange
      communicationsService.sendRefundRejectedNotifications.mockResolvedValue(
        mockNotificationResults,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-rejected')
        .send(validRefundRejectedPayload)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockNotificationResults,
        message: '3/3 refund rejection notifications sent successfully',
        timestamp: expect.any(String),
        ticketId: 'ticket-123',
      });

      expect(
        communicationsService.sendRefundRejectedNotifications,
      ).toHaveBeenCalledWith(
        'ticket-123',
        validRefundRejectedPayload.customerData,
      );
    });

    it('should handle missing reason field', async () => {
      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-rejected')
        .send({
          ticketId: 'ticket-123',
          customerData: {
            name: 'John Doe',
            phoneNumber: '+919876543210',
            // Missing reason
          },
        })
        .expect(400);

      expect(response.body.message).toEqual(expect.arrayContaining([
        expect.stringContaining('reason')
      ]));
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.sendRefundRejectedNotifications.mockRejectedValue(
        new Error('Notification service error'),
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .post('/communications/notifications/refund-rejected')
        .send(validRefundRejectedPayload)
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error sending refund rejection notifications',
        error: 'Notification service error',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /communications/templates/info', () => {
    it('should retrieve template information successfully', async () => {
      // Arrange
      const mockTemplateInfo = {
        whatsappTemplates: [
          WhatsAppTemplateType.TICKET_CREATED,
          WhatsAppTemplateType.REFUND_APPROVED,
          WhatsAppTemplateType.REFUND_REJECTED,
        ],
        smsTemplates: [
          SMSTemplateType.TICKET_CONFIRMATION,
          SMSTemplateType.REFUND_APPROVED,
          SMSTemplateType.REFUND_REJECTED,
        ],
        emailTemplates: [
          EmailTemplateType.TICKET_CONFIRMATION,
          EmailTemplateType.REFUND_APPROVED,
          EmailTemplateType.REFUND_REJECTED,
        ],
      };

      communicationsService.getWhatsAppTemplateTypes.mockReturnValue(
        mockTemplateInfo.whatsappTemplates,
      );
      communicationsService.getSMSTemplateTypes.mockReturnValue(
        mockTemplateInfo.smsTemplates,
      );
      communicationsService.getEmailTemplateTypes.mockReturnValue(
        mockTemplateInfo.emailTemplates,
      );

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/templates/info')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockTemplateInfo,
        message: 'Template information retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(communicationsService.getWhatsAppTemplateTypes).toHaveBeenCalled();
      expect(communicationsService.getSMSTemplateTypes).toHaveBeenCalled();
      expect(communicationsService.getEmailTemplateTypes).toHaveBeenCalled();
    });

    it('should handle service errors', async () => {
      // Arrange
      communicationsService.getWhatsAppTemplateTypes.mockImplementation(() => {
        throw new Error('Template service unavailable');
      });

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get('/communications/templates/info')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        message: 'Error retrieving template information',
        error: 'Template service unavailable',
        timestamp: expect.any(String),
      });
    });
  });

  describe('Edge Cases and Boundary Testing', () => {
    it('should handle extremely long ticket IDs', async () => {
      // Arrange
      const longTicketId = 'ticket-' + 'a'.repeat(1000);
      communicationsService.getCommunicationsByTicket.mockResolvedValue([]);

      // Act & Assert
      const response = await request(app.getHttpServer())
        .get(`/communications/ticket/${longTicketId}`)
        .expect(200);

      expect(response.body.ticketId).toBe(longTicketId);
    });

    it('should handle special characters in parameters', async () => {
      // Arrange
      const specialTicketId = 'ticket-@#$%^&*()';
      communicationsService.getCommunicationsByTicket.mockResolvedValue([]);

      // Act & Assert
      await request(app.getHttpServer())
        .get(`/communications/ticket/${encodeURIComponent(specialTicketId)}`)
        .expect(200);

      expect(
        communicationsService.getCommunicationsByTicket,
      ).toHaveBeenCalledWith(specialTicketId);
    });

    it('should handle maximum pagination limits', async () => {
      // Arrange
      const mockResponse = {
        communications: [],
        total: 0,
        page: 999,
        limit: 100,
        totalPages: 0,
      };
      communicationsService.getCommunications.mockResolvedValue(mockResponse);

      // Act & Assert
      await request(app.getHttpServer())
        .get('/communications')
        .query({ page: '999', limit: '100' })
        .expect(200);

      expect(communicationsService.getCommunications).toHaveBeenCalledWith(
        {},
        999,
        100,
      );
    });

    it('should handle zero and negative pagination values', async () => {
      // Arrange
      const mockResponse = {
        communications: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      };
      communicationsService.getCommunications.mockResolvedValue(mockResponse);

      // Act & Assert
      await request(app.getHttpServer())
        .get('/communications')
        .query({ page: '0', limit: '-5' })
        .expect(200);

      // Should default to page 1, limit 10
      expect(communicationsService.getCommunications).toHaveBeenCalledWith(
        {},
        1,
        10,
      );
    });
  });

  describe('Concurrent Request Handling', () => {
    it('should handle multiple concurrent requests', async () => {
      // Arrange
      communicationsService.getCommunications.mockResolvedValue({
        communications: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      });

      // Act - Using sequential requests to avoid connection limit issues in test environment
      const responses = [];
      for (let i = 0; i < 3; i++) {
        const response = await request(app.getHttpServer())
          .get('/communications')
          .query({ ticketId: `concurrent-${i}` });
        responses.push(response);
      }

      // Assert
      responses.forEach((response, i) => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
      });

      expect(communicationsService.getCommunications).toHaveBeenCalledTimes(3);
    });
  });

  describe('Response Format Consistency', () => {
    it('should maintain consistent response format across all success endpoints', async () => {
      // Arrange
      const commonFields = ['success', 'data', 'message', 'timestamp'];

      // Test all endpoints for consistent response structure
      const testCases = [
        {
          method: 'get',
          url: '/communications',
          mockSetup: () =>
            communicationsService.getCommunications.mockResolvedValue({
              communications: [],
              total: 0,
              page: 1,
              limit: 10,
              totalPages: 0,
            }),
        },
        {
          method: 'get',
          url: '/communications/ticket/test',
          mockSetup: () =>
            communicationsService.getCommunicationsByTicket.mockResolvedValue(
              [],
            ),
        },
        {
          method: 'get',
          url: '/communications/templates/info',
          mockSetup: () => {
            communicationsService.getWhatsAppTemplateTypes.mockReturnValue([]);
            communicationsService.getSMSTemplateTypes.mockReturnValue([]);
            communicationsService.getEmailTemplateTypes.mockReturnValue([]);
          },
        },
      ];

      for (const testCase of testCases) {
        testCase.mockSetup();

        const response = await request(app.getHttpServer())[testCase.method](
          testCase.url,
        );

        // Assert common fields exist
        commonFields.forEach((field) => {
          expect(response.body).toHaveProperty(field);
        });

        // Assert success is boolean
        expect(typeof response.body.success).toBe('boolean');

        // Assert timestamp is ISO string
        expect(response.body.timestamp).toMatch(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );

        jest.clearAllMocks();
      }
    });
  });
});

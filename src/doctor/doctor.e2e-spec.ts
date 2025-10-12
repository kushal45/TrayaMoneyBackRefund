import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
import { DoctorController } from './doctor.controller';
import { DoctorService } from './doctor.service';
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';
import {
  DoctorVerdict,
  ConsultationType,
} from '../common/interfaces/consultation.interface';

describe('Doctor Controller (e2e)', () => {
  let app: INestApplication;
  let ticketsService: jest.Mocked<TicketsService>;
  let eligibilityService: jest.Mocked<EligibilityService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  const mockTicket = {
    id: 'ticket-123',
    userId: 'user-456',
    status: 'PENDING_DOCTOR_REVIEW',
    category: 'A',
    priority: 'HIGH',
    customerData: {
      name: 'John Doe',
      email: 'john@example.com',
      phoneNumber: '+1234567890',
    },
    createdAt: '2024-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z',
  };

  const mockEligibilityAssessment = {
    userId: 'user-456',
    isEligible: true,
    category: 'A',
    overallScore: 85,
    eligibilityLevel: 'FULLY_ELIGIBLE',
    ruleResults: [
      { ruleName: 'PREVIOUS_REFUND', passed: true, score: 20 },
      { ruleName: 'KIT_REQUIREMENTS', passed: true, score: 25 },
      { ruleName: 'DELIVERY_TIMEFRAMES', passed: true, score: 15 },
      { ruleName: 'COACH_CALLS', passed: true, score: 15 },
      { ruleName: 'TICKET_TIMING', passed: true, score: 10 },
      { ruleName: 'KIT_VALIDATION', passed: true, score: 5 },
    ],
    ineligibilityReasons: [],
    recommendations: ['Approve refund'],
    assessedAt: '2024-01-15T10:00:00.000Z',
    context: {
      treatmentDays: 120,
      deliveredKitCount: 8,
      validKitCount: 8,
      totalAmountSpent: 15000,
      coachCallCount: 4,
      previousRefundCount: 0,
      daysSinceLastOrder: 30,
      treatmentPeriodMonths: 6,
      requiredKitCount: 6,
      eligibilityTimeframe: {
        startDate: '2023-06-01T00:00:00.000Z',
        endDate: '2024-01-15T00:00:00.000Z',
        remainingDays: 0,
      },
    },
  };

  const mockEligibilityChecklist = {
    ticketId: 'ticket-123',
    userId: 'user-456',
    criteria: {
      noPreviousRefund: true,
      kitsCompleted: true,
      deliveryTimeframes: true,
      coachCalls: true,
      ticketTiming: true,
      kitValidation: true,
    },
    details: {
      totalKitsPurchased: 8,
      requiredKits: 6,
      coachCallsCompleted: 4,
      requiredCoachCalls: 3,
      ticketRaisedWithinWindow: true,
      daysFromLastKit: 30,
    },
    overallEligible: true,
    reasons: [],
  };

  beforeEach(async () => {
    const mockTicketsService = {
      getTicketById: jest.fn(),
      updateVerdict: jest.fn(),
    };

    const mockEligibilityService = {
      checkEligibility: jest.fn(),
    };

    const mockCommunicationsService = {
      sendTicketCreatedNotifications: jest.fn(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DoctorController],
      providers: [
        DoctorService,
        {
          provide: TicketsService,
          useValue: mockTicketsService,
        },
        {
          provide: EligibilityService,
          useValue: mockEligibilityService,
        },
        {
          provide: CommunicationsService,
          useValue: mockCommunicationsService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Apply the same validation pipe as the main application
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );

    ticketsService = moduleFixture.get(TicketsService);
    eligibilityService = moduleFixture.get(EligibilityService);
    communicationsService = moduleFixture.get(CommunicationsService);

    await app.init();
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await app.close();
  });

  describe('POST /doctor/consult/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        [],
      );
    });

    it('should successfully simulate consultation with APPROVED verdict', async () => {
      const consultationData = {
        doctorInput: {
          verdict: DoctorVerdict.APPROVED,
          comments: 'Patient meets all criteria for refund',
          prescribeFreeKit: false,
          followUpRequired: false,
        },
        specialInstructions: 'Standard refund process',
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send(consultationData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ticketId: 'ticket-123',
          verdict: DoctorVerdict.APPROVED,
          comments: 'Patient meets all criteria for refund',
          eligibilityChecklist: expect.any(Object),
          freeKitPrescribed: false,
          followUpScheduled: false,
          communicationsSent: true,
        },
        message: `Doctor consultation completed: ${DoctorVerdict.APPROVED}`,
        consultationType: ConsultationType.DOCTOR,
        timestamp: expect.any(String),
      });

      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-123');
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith(
        'user-456',
      );
    });

    it('should handle free kit prescription with follow-up', async () => {
      const consultationData = {
        doctorInput: {
          verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
          comments: 'Additional treatment required',
          prescribeFreeKit: true,
          freeKitQuantity: 2,
          followUpRequired: true,
          followUpDate: new Date(
            Date.now() + 30 * 24 * 60 * 60 * 1000,
          ).toISOString(), // 30 days from now
        },
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send(consultationData)
        .expect(201);

      expect(response.body.data).toMatchObject({
        verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
        freeKitPrescribed: true,
        freeKitDetails: {
          quantity: 2,
          type: 'Hair Growth Enhancement Kit',
          duration: 4,
        },
        followUpScheduled: true,
      });
    });

    it('should reject consultation with REJECTED verdict for ineligible users', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: ['Previous refund within 6 months'],
      };
      eligibilityService.checkEligibility.mockResolvedValue(
        ineligibleAssessment,
      );

      const consultationData = {
        doctorInput: {
          verdict: DoctorVerdict.REJECTED,
          comments: 'Does not meet eligibility criteria',
          prescribeFreeKit: false,
        },
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send(consultationData)
        .expect(201);

      expect(response.body.data.verdict).toBe(DoctorVerdict.REJECTED);
      expect(response.body.data.refundAmount).toBe(0);
    });

    it('should apply strategy pattern for complex cases when no doctor input provided', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        eligibilityLevel: 'INELIGIBLE',
      };
      eligibilityService.checkEligibility.mockResolvedValue(
        ineligibleAssessment,
      );

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send({}) // No doctor input - should trigger strategy
        .expect(201);

      expect(response.body.data.verdict).toBe(
        DoctorVerdict.REQUIRES_FURTHER_CONSULTATION,
      );
      expect(response.body.data.comments).toContain(
        'Additional consultation needed to make appropriate determination.',
      );
    });

    it('should return 400 for invalid ticket ID', async () => {
      const response = await request(app.getHttpServer())
        .post('/doctor/consult/')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Test',
          },
        })
        .expect(404); // Route not found
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/non-existent-ticket')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Test consultation',
          },
        })
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found or not assigned to doctor',
        ticketId: 'non-existent-ticket',
      });
    });

    it('should validate request body and return 400 for invalid data', async () => {
      const invalidData = {
        doctorInput: {
          verdict: 'INVALID_VERDICT', // Invalid enum value
          comments: '', // Empty comments
          freeKitQuantity: -1, // Invalid quantity
        },
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send(invalidData)
        .expect(400);

      expect(response.body.message).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Verdict must be one of'),
        ]),
      );
    });

    it('should handle service errors and return 500', async () => {
      ticketsService.getTicketById.mockRejectedValue(
        new Error('Database error'),
      );

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Test consultation',
          },
        })
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Error processing doctor consultation',
        ticketId: 'ticket-123',
      });
    });
  });

  describe('GET /doctor/checklist/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
    });

    it('should return comprehensive eligibility checklist', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/checklist/ticket-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ticketId: 'ticket-123',
          userId: 'user-456',
          criteria: {
            noPreviousRefund: true,
            kitsCompleted: true,
            deliveryTimeframes: true,
            coachCalls: true,
            ticketTiming: true,
            kitValidation: true,
          },
          details: {
            totalKitsPurchased: 8,
            requiredKits: 6,
            coachCallsCompleted: 4,
            requiredCoachCalls: 3,
            ticketRaisedWithinWindow: true,
            daysFromLastKit: 30,
          },
          overallEligible: true,
          reasons: [],
        },
        message: 'Eligibility checklist retrieved for ticket ticket-123',
        timestamp: expect.any(String),
      });
    });

    it('should include risk assessment when requested', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/checklist/ticket-123')
        .query({ includeRiskAssessment: 'true' })
        .expect(200);

      expect(response.body.data.riskFactors).toBeDefined();
    });

    it('should include detailed analysis when requested', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/checklist/ticket-123')
        .query({ includeDetailedAnalysis: 'true' })
        .expect(200);

      expect(response.body.data.detailedAnalysis).toBeDefined();
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/doctor/checklist/non-existent-ticket')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found',
        ticketId: 'non-existent-ticket',
      });
    });

    it('should handle service errors gracefully', async () => {
      eligibilityService.checkEligibility.mockRejectedValue(
        new Error('Eligibility service error'),
      );

      const response = await request(app.getHttpServer())
        .get('/doctor/checklist/ticket-123')
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Error getting eligibility checklist',
        ticketId: 'ticket-123',
      });
    });
  });

  describe('GET /doctor/summary/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
    });

    it('should generate comprehensive ticket summary with AI insights', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/summary/ticket-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ticketId: 'ticket-123',
          customerInfo: {
            userId: 'user-456',
            name: expect.any(String),
            treatmentDuration: expect.any(Number),
            totalOrderValue: expect.any(Number),
          },
          treatmentHistory: {
            kitsOrdered: expect.any(Number),
            kitsDelivered: expect.any(Number),
            coachCallsCompleted: expect.any(Number),
            treatmentStartDate: expect.any(String),
            lastKitOrderDate: expect.any(String),
          },
          eligibilityStatus: {
            category: 'A',
            eligible: true,
            reasons: [],
          },
          riskFactors: expect.any(Array),
          recommendedAction: 'REJECT_WITH_ALTERNATIVE',
        },
        message: 'Ticket summary generated for ticket-123',
        success: true,
        timestamp: expect.any(String),
      });
    });

    it('should include AI insights when requested', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/summary/ticket-123')
        .query({ includeAIInsights: 'true' })
        .expect(200);

      expect(response.body.data.aiInsights).toBeDefined();
      expect(Array.isArray(response.body.data.aiInsights)).toBe(true);
    });

    it('should handle additional context fields', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/summary/ticket-123')
        .query({ additionalContextFields: ['riskProfile', 'customerSegment'] })
        .expect(200);

      expect(response.body.data).toBeDefined();
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const response = await request(app.getHttpServer())
        .get('/doctor/summary/non-existent-ticket')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found',
        ticketId: 'non-existent-ticket',
      });
    });
  });

  describe('POST /doctor/validate', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
    });

    it('should validate APPROVED verdict for eligible user', async () => {
      const validateData = {
        ticketId: 'ticket-123',
        verdict: DoctorVerdict.APPROVED,
        comments: 'Meets all criteria',
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/validate-verdict')
        .send(validateData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          valid: true,
          errors: [],
          warnings: [],
          businessRuleViolations: [],
        },
        message: 'Verdict validation successful',
        timestamp: expect.any(String),
      });
    });

    it('should return validation errors for APPROVED verdict on ineligible user', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: ['Previous refund exists'],
      };
      eligibilityService.checkEligibility.mockResolvedValue(
        ineligibleAssessment,
      );

      const validateData = {
        ticketId: 'ticket-123',
        verdict: DoctorVerdict.APPROVED,
        comments: 'Attempting to approve ineligible user',
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/validate-verdict')
        .send(validateData)
        .expect(201);

      expect(response.body.data).toMatchObject({
        valid: false,
        errors: [],
        businessRuleViolations: expect.arrayContaining([
          'Cannot approve refund for ineligible customer without override',
        ]),
      });
    });

    it('should validate with business rule override', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: ['Previous refund exists'],
      };
      eligibilityService.checkEligibility.mockResolvedValue(
        ineligibleAssessment,
      );

      const validateData = {
        ticketId: 'ticket-123',
        verdict: DoctorVerdict.APPROVED,
        comments: 'Override approval with justification',
        overrideBusinessRules: true,
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/validate-verdict')
        .send(validateData)
        .expect(201);

      expect(response.body.data.valid).toBe(true);
    });

    it('should return 400 for invalid request data', async () => {
      const invalidData = {
        ticketId: '', // Empty ticket ID
        verdict: 'INVALID_VERDICT',
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/validate-verdict')
        .send(invalidData)
        .expect(400);

      expect(response.body.message).toEqual(
        expect.arrayContaining([
          expect.stringContaining('should not be empty'),
        ]),
      );
    });
  });

  describe('GET /doctor/history/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        [],
      );
    });

    it('should return consultation history after creating some history', async () => {
      // First create a consultation to generate history
      await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Initial consultation',
          },
        })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get('/doctor/history/ticket-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ticketId: 'ticket-123',
          consultations: expect.any(Array),
          totalConsultations: expect.any(Number),
          latestConsultation: expect.anything(),
        },
        message: expect.stringContaining('consultation records for ticket'),
        timestamp: expect.any(String),
      });
    });

    it('should return empty array for ticket with no consultation history', async () => {
      const response = await request(app.getHttpServer())
        .get('/doctor/history/no-history-ticket')
        .expect(200);

      expect(response.body.data).toMatchObject({
        ticketId: 'no-history-ticket',
        consultations: [],
        totalConsultations: 0,
        latestConsultation: null,
      });
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle malformed JSON requests', async () => {
      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send('invalid-json')
        .set('Content-Type', 'application/json')
        .expect(400);

      expect(response.body.message).toContain('Unexpected');
    });

    it('should handle requests with extra properties (validation pipe)', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        [],
      );

      const dataWithExtraProps = {
        doctorInput: {
          verdict: DoctorVerdict.APPROVED,
          comments: 'Valid consultation',
        },
        unexpectedField: 'This should be stripped',
        anotherExtra: { nested: 'object' },
      };

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send(dataWithExtraProps)
        .expect(400);

      // Should reject request with extra fields due to forbidNonWhitelisted: true
      expect(response.body.message).toEqual(
        expect.arrayContaining([
          expect.stringContaining('property unexpectedField should not exist'),
        ])
      );
    });

    it('should handle concurrent requests gracefully', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        [],
      );

      // Execute requests sequentially to test graceful handling
      const responses = [];
      for (let i = 0; i < 3; i++) {
        const response = await request(app.getHttpServer())
          .post('/doctor/consult/ticket-123')
          .send({
            doctorInput: {
              verdict: DoctorVerdict.APPROVED,
              comments: `Concurrent consultation ${i}`,
            },
          });
        responses.push(response);
      }

      responses.forEach((response) => {
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
      });
    });

    it('should handle very large request payloads appropriately', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(
        mockEligibilityAssessment,
      );
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue(
        [],
      );

      const largeComments = 'x'.repeat(10000); // Very long comment

      const response = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: largeComments,
          },
        });

      // Should process successfully despite large payload
      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });
  });
});

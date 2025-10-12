import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
import { ComplaintsController } from './complaints.controller';
import { ComplaintsService } from './complaints.service';
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';
import {
  ComplaintsDecision,
  EscalationReason,
  SpecialCaseType,
  ConsultationType,
} from '../common/interfaces/consultation.interface';

describe('Complaints Controller (e2e)', () => {
  let app: INestApplication;
  let ticketsService: jest.Mocked<TicketsService>;
  let eligibilityService: jest.Mocked<EligibilityService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  const mockTicket = {
    id: 'ticket-123',
    userId: 'user-456',
    status: 'PENDING_COMPLAINTS_REVIEW',
    category: 'B',
    priority: 'HIGH',
    customerData: {
      name: 'Jane Doe',
      email: 'jane@example.com',
      phoneNumber: '+1234567890',
    },
    createdAt: '2024-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z',
  };

  const mockEligibilityAssessment = {
    userId: 'user-456',
    isEligible: false,
    category: 'B',
    overallScore: 35,
    eligibilityLevel: 'INELIGIBLE',
    ruleResults: [],
    ineligibilityReasons: ['Previous refund within 6 months', 'Insufficient kit completion'],
    recommendations: ['Consider free kit offer', 'Escalate for review'],
    assessedAt: '2024-01-15T10:00:00.000Z',
    context: {
      treatmentDays: 45,
      deliveredKitCount: 3,
      validKitCount: 2,
      totalAmountSpent: 8000,
      coachCallCount: 1,
      previousRefundCount: 1,
      daysSinceLastOrder: 15,
      treatmentPeriodMonths: 3,
      requiredKitCount: 6,
      eligibilityTimeframe: {
        startDate: '2023-12-01T00:00:00.000Z',
        endDate: '2024-01-15T00:00:00.000Z',
        remainingDays: 0,
      },
    },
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
      controllers: [ComplaintsController],
      providers: [
        ComplaintsService,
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
    app.useGlobalPipes(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }));

    ticketsService = moduleFixture.get(TicketsService);
    eligibilityService = moduleFixture.get(EligibilityService);
    communicationsService = moduleFixture.get(CommunicationsService);

    await app.init();
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await app.close();
  });

  describe('POST /complaints/review/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);
    });

    it('should successfully review ticket with free kit offer', async () => {
      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Offering free kit as goodwill gesture',
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          reviewId: expect.any(String),
          ticketId: 'ticket-123',
          decision: ComplaintsDecision.PROVIDE_FREE_KIT,
          comments: 'Offering free kit as goodwill gesture',
          escalated: false,
          freeKitOffered: true,
          freeKitDetails: {
            quantity: 1,
            duration: 4,
            type: 'Standard Kit',
            estimatedDelivery: expect.any(String),
          },
          specialCaseHandling: false,
          customerSatisfactionScore: expect.any(Number),
          nextSteps: expect.any(Array),
          timeline: {
            reviewed: expect.any(String),
            nextAction: expect.any(String),
            expectedResolution: expect.any(String),
          },
          communicationsSent: true,
        },
        message: `Complaints review completed: ${ComplaintsDecision.PROVIDE_FREE_KIT}`,
        consultationType: ConsultationType.COMPLAINTS,
        timestamp: expect.any(String),
      });

      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-123');
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith('user-456');
    });

    it('should approve refund with override justification', async () => {
      const reviewData = {
        decision: ComplaintsDecision.APPROVE_REFUND,
        comments: 'OVERRIDE - Compassionate grounds for refund approval',
        specialInstructions: 'Customer facing financial hardship',
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(201);

      expect(response.body.data.decision).toBe(ComplaintsDecision.APPROVE_REFUND);
      expect(response.body.data.escalated).toBe(true); // Auto-escalation for refund approvals
      expect(response.body.data.customerSatisfactionScore).toBe(5.0);
    });

    it('should reject refund with proper justification', async () => {
      const reviewData = {
        decision: ComplaintsDecision.REJECT,
        comments: 'Customer does not meet eligibility criteria and no exceptional circumstances',
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(201);

      expect(response.body.data.decision).toBe(ComplaintsDecision.REJECT);
      expect(response.body.data.customerSatisfactionScore).toBeLessThan(3);
    });

    it('should handle escalation scenarios', async () => {
      const reviewData = {
        decision: ComplaintsDecision.ESCALATE_TO_SENIOR,
        comments: 'Complex case requiring senior review',
        escalationReason: EscalationReason.COMPLEX_CASE,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(201);

      expect(response.body.data.decision).toBe(ComplaintsDecision.ESCALATE_TO_SENIOR);
      expect(response.body.data.escalated).toBe(true);
      expect(response.body.data.escalationLevel).toBeGreaterThan(0);
    });

    it('should handle legal threat scenarios with special case handling', async () => {
      const reviewData = {
        decision: ComplaintsDecision.ESCALATE_TO_SENIOR,
        comments: 'Customer mentioned legal action and lawsuit proceedings',
        escalationReason: EscalationReason.LEGAL_THREAT,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(201);

      expect(response.body.data.escalated).toBe(true);
      expect(response.body.data.specialCaseHandling).toBe(true);
    });

    it('should return 400 for excessive free kit quantity', async () => {
      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Excessive free kit offer',
        freeKitOffer: {
          quantity: 10, // Exceeds maximum allowed (5)
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Invalid review request');
    });

    it('should return 400 for refund approval without override justification', async () => {
      const reviewData = {
        decision: ComplaintsDecision.APPROVE_REFUND,
        comments: 'Approving refund without proper justification',
        // Missing override justification
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(400);

      expect(response.body.message).toContain('Invalid review request');
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Review for non-existent ticket',
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/non-existent-ticket')
        .send(reviewData)
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found or not assigned to complaints team',
        ticketId: 'non-existent-ticket',
      });
    });

    it('should return 400 for empty ticket ID', async () => {
      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Valid review data',
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/   ') // Empty/whitespace ticket ID
        .send(reviewData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Ticket ID is required');
    });

    it('should validate request body and return 400 for invalid data', async () => {
      const invalidData = {
        decision: 'INVALID_DECISION', // Invalid enum value
        comments: '', // Empty comments
        freeKitOffer: {
          quantity: -1, // Invalid quantity
          duration: 0, // Invalid duration
          kitType: '', // Empty kit type
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(invalidData)
        .expect(400);

      expect(response.body.message).toContain('validation');
    });

    it('should handle service errors and return 500', async () => {
      ticketsService.getTicketById.mockRejectedValue(new Error('Database error'));

      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Valid review',
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData)
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Error processing complaints review',
        ticketId: 'ticket-123',
      });
    });
  });

  describe('POST /complaints/escalate', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      ticketsService.updateVerdict.mockResolvedValue(undefined);
    });

    it('should successfully escalate ticket for legal threat', async () => {
      const escalationData = {
        ticketId: 'ticket-123',
        escalationReason: EscalationReason.LEGAL_THREAT,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(escalationData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          escalationId: expect.any(String),
          ticketId: 'ticket-123',
          escalatedTo: 'Legal Department',
          escalationLevel: 3, // High level for legal threats
          reason: EscalationReason.LEGAL_THREAT,
          priority: 'URGENT',
          deadline: expect.any(String),
          additionalContext: expect.any(Object),
        },
        message: `Ticket escalated successfully: ${EscalationReason.LEGAL_THREAT}`,
        timestamp: expect.any(String),
      });

      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-123');
    });

    it('should escalate VIP customer issues appropriately', async () => {
      const escalationData = {
        ticketId: 'ticket-123',
        escalationReason: EscalationReason.VIP_CUSTOMER,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(escalationData)
        .expect(201);

      expect(response.body.data.escalatedTo).toBe('VIP Support Team');
      expect(response.body.data.escalationLevel).toBe(2);
      expect(response.body.data.priority).toBe('HIGH');
    });

    it('should handle complex case escalations', async () => {
      const escalationData = {
        ticketId: 'ticket-123',
        escalationReason: EscalationReason.COMPLEX_CASE,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(escalationData)
        .expect(201);

      expect(response.body.data.escalatedTo).toBe('Senior Complaints Team');
      expect(response.body.data.escalationLevel).toBe(1);
      expect(response.body.data.priority).toBe('MEDIUM');
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const escalationData = {
        ticketId: 'non-existent-ticket',
        escalationReason: EscalationReason.COMPLEX_CASE,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(escalationData)
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found',
        ticketId: 'non-existent-ticket',
      });
    });

    it('should validate request data and return 400 for invalid escalation reason', async () => {
      const invalidData = {
        ticketId: 'ticket-123',
        escalationReason: 'INVALID_REASON',
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(invalidData)
        .expect(400);

      expect(response.body.message).toContain('validation');
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteData = {
        ticketId: 'ticket-123',
        // Missing escalationReason
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send(incompleteData)
        .expect(400);

      expect(response.body.message).toContain('validation');
    });
  });

  describe('POST /complaints/special-case', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
    });

    it('should handle legal threat special case', async () => {
      const specialCaseData = {
        ticketId: 'ticket-123',
        caseType: SpecialCaseType.LEGAL_THREAT,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send(specialCaseData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ticketId: 'ticket-123',
          caseType: SpecialCaseType.LEGAL_THREAT,
          escalationRequired: true,
          immediateActions: expect.arrayContaining([
            'Preserve all communication records',
            'Alert legal department',
          ]),
          restrictions: expect.arrayContaining([
            'No direct customer communication without legal approval',
          ]),
          specialInstructions: expect.any(Array),
        },
        message: `Special case handled: ${SpecialCaseType.LEGAL_THREAT}`,
        timestamp: expect.any(String),
      });
    });

    it('should handle VIP customer special case', async () => {
      const specialCaseData = {
        ticketId: 'ticket-123',
        caseType: SpecialCaseType.VIP_CUSTOMER,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send(specialCaseData)
        .expect(201);

      expect(response.body.data.caseType).toBe(SpecialCaseType.VIP_CUSTOMER);
      expect(response.body.data.immediateActions).toContain('Assign VIP support manager');
      expect(response.body.data.escalationRequired).toBe(false); // VIPs don't auto-escalate
    });

    it('should handle media attention cases', async () => {
      const specialCaseData = {
        ticketId: 'ticket-123',
        caseType: SpecialCaseType.MEDIA_ATTENTION,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send(specialCaseData)
        .expect(201);

      expect(response.body.data.caseType).toBe(SpecialCaseType.MEDIA_ATTENTION);
      expect(response.body.data.escalationRequired).toBe(true);
      expect(response.body.data.immediateActions).toContain('Alert PR department');
    });

    it('should handle regulatory complaint cases', async () => {
      const specialCaseData = {
        ticketId: 'ticket-123',
        caseType: SpecialCaseType.REGULATORY_COMPLAINT,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send(specialCaseData)
        .expect(201);

      expect(response.body.data.caseType).toBe(SpecialCaseType.REGULATORY_COMPLAINT);
      expect(response.body.data.escalationRequired).toBe(true);
      expect(response.body.data.immediateActions).toContain('Notify compliance team');
    });

    it('should return 404 for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      const specialCaseData = {
        ticketId: 'non-existent-ticket',
        caseType: SpecialCaseType.LEGAL_THREAT,
      };

      const response = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send(specialCaseData)
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        message: 'Ticket not found',
        ticketId: 'non-existent-ticket',
      });
    });
  });

  describe('GET /complaints/history/:ticketId', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);
    });

    it('should return consultation history after creating some history', async () => {
      // First create a review to generate history
      await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send({
          decision: ComplaintsDecision.PROVIDE_FREE_KIT,
          comments: 'Initial review',
          freeKitOffer: {
            quantity: 1,
            duration: 4,
            kitType: 'Standard Kit',
          },
        })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get('/complaints/history/ticket-123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.arrayContaining([
          expect.objectContaining({
            ticketId: 'ticket-123',
            consultationType: ConsultationType.COMPLAINTS,
            consultantName: 'Complaints Agent',
            verdict: ComplaintsDecision.PROVIDE_FREE_KIT,
            comments: 'Initial review',
          }),
        ]),
        message: 'Consultation history retrieved for ticket-123',
        timestamp: expect.any(String),
      });
    });

    it('should return empty array for ticket with no consultation history', async () => {
      const response = await request(app.getHttpServer())
        .get('/complaints/history/no-history-ticket')
        .expect(200);

      expect(response.body.data).toEqual([]);
    });

    it('should include pagination parameters', async () => {
      const response = await request(app.getHttpServer())
        .get('/complaints/history/ticket-123')
        .query({ page: '1', limit: '10' })
        .expect(200);

      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle malformed JSON requests', async () => {
      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send('invalid-json')
        .set('Content-Type', 'application/json')
        .expect(400);

      expect(response.body.message).toContain('Unexpected');
    });

    it('should handle requests with extra properties (validation pipe)', async () => {
      const dataWithExtraProps = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Valid review',
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
        unexpectedField: 'This should be stripped',
        anotherExtra: { nested: 'object' },
      };

      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(dataWithExtraProps);

      // Should process successfully, stripping extra fields
      expect(response.status).toBe(201);
    });

    it('should handle concurrent review requests gracefully', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      const requests = Array.from({ length: 3 }, (_, i) =>
        request(app.getHttpServer())
          .post('/complaints/review/ticket-123')
          .send({
            decision: ComplaintsDecision.PROVIDE_FREE_KIT,
            comments: `Concurrent review ${i}`,
            freeKitOffer: {
              quantity: 1,
              duration: 4,
              kitType: 'Standard Kit',
            },
          })
      );

      const responses = await Promise.all(requests);

      responses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
      });
    });

    it('should handle very large comment payloads appropriately', async () => {
      const largeComments = 'x'.repeat(10000); // Very long comment

      const reviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: largeComments,
        freeKitOffer: {
          quantity: 1,
          duration: 4,
          kitType: 'Standard Kit',
        },
      };

      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(reviewData);

      // Should either accept or reject based on validation rules
      expect([200, 201, 400]).toContain(response.status);
    });

    it('should handle edge case with minimum valid free kit offer', async () => {
      const minimalReviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Minimal valid review',
        freeKitOffer: {
          quantity: 1, // Minimum valid quantity
          duration: 1, // Minimum valid duration
          kitType: 'Basic Kit',
        },
      };

      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(minimalReviewData)
        .expect(201);

      expect(response.body.data.freeKitOffered).toBe(true);
      expect(response.body.data.freeKitDetails.quantity).toBe(1);
    });

    it('should handle maximum valid free kit offer', async () => {
      const maximalReviewData = {
        decision: ComplaintsDecision.PROVIDE_FREE_KIT,
        comments: 'Maximum valid review',
        freeKitOffer: {
          quantity: 5, // Maximum allowed quantity
          duration: 12, // Maximum valid duration
          kitType: 'Premium Kit',
        },
      };

      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      const response = await request(app.getHttpServer())
        .post('/complaints/review/ticket-123')
        .send(maximalReviewData)
        .expect(201);

      expect(response.body.data.freeKitOffered).toBe(true);
      expect(response.body.data.freeKitDetails.quantity).toBe(5);
    });

    it('should handle various escalation reasons correctly', async () => {
      const escalationReasons = [
        EscalationReason.COMPLEX_CASE,
        EscalationReason.VIP_CUSTOMER,
        EscalationReason.LEGAL_THREAT,
        EscalationReason.POLICY_EXCEPTION,
        EscalationReason.CUSTOMER_DISSATISFACTION,
      ];

      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      ticketsService.updateVerdict.mockResolvedValue(undefined);

      for (const reason of escalationReasons) {
        const response = await request(app.getHttpServer())
          .post('/complaints/escalate')
          .send({
            ticketId: 'ticket-123',
            escalationReason: reason,
          })
          .expect(201);

        expect(response.body.data.reason).toBe(reason);
        expect(response.body.data.escalationLevel).toBeGreaterThanOrEqual(1);
        expect(response.body.data.escalatedTo).toBeDefined();
      }
    });

    it('should handle various special case types correctly', async () => {
      const specialCaseTypes = [
        SpecialCaseType.LEGAL_THREAT,
        SpecialCaseType.VIP_CUSTOMER,
        SpecialCaseType.MEDIA_ATTENTION,
        SpecialCaseType.REGULATORY_COMPLAINT,
      ];

      ticketsService.getTicketById.mockResolvedValue(mockTicket);

      for (const caseType of specialCaseTypes) {
        const response = await request(app.getHttpServer())
          .post('/complaints/special-case')
          .send({
            ticketId: 'ticket-123',
            caseType: caseType,
          })
          .expect(201);

        expect(response.body.data.caseType).toBe(caseType);
        expect(response.body.data.immediateActions).toBeDefined();
        expect(Array.isArray(response.body.data.immediateActions)).toBe(true);
      }
    });
  });
});
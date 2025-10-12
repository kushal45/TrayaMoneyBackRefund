import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
import { DoctorController } from '../doctor/doctor.controller';
import { DoctorService } from '../doctor/doctor.service';
import { ComplaintsController } from '../complaints/complaints.controller';
import { ComplaintsService } from '../complaints/complaints.service';
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';
import {
  DoctorVerdict,
  ComplaintsDecision,
  ConsultationType,
  EscalationReason,
  SpecialCaseType,
} from '../common/interfaces/consultation.interface';

describe('Cross-Module Integration (e2e)', () => {
  let app: INestApplication;
  let ticketsService: jest.Mocked<TicketsService>;
  let eligibilityService: jest.Mocked<EligibilityService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  // Mock data for eligible Category A customer
  const eligibleTicket = {
    id: 'ticket-eligible-123',
    userId: 'user-eligible-456',
    status: 'PENDING_DOCTOR_REVIEW',
    category: 'A',
    priority: 'MEDIUM',
    customerData: {
      name: 'John Eligible',
      email: 'john.eligible@example.com',
      phoneNumber: '+1234567890',
    },
    createdAt: '2024-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z',
  };

  const eligibleAssessment = {
    userId: 'user-eligible-456',
    isEligible: true,
    category: 'A',
    overallScore: 85,
    eligibilityLevel: 'FULLY_ELIGIBLE',
    ruleResults: [],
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

  // Mock data for ineligible Category B customer
  const ineligibleTicket = {
    id: 'ticket-ineligible-456',
    userId: 'user-ineligible-789',
    status: 'PENDING_COMPLAINTS_REVIEW',
    category: 'B',
    priority: 'HIGH',
    customerData: {
      name: 'Jane Ineligible',
      email: 'jane.ineligible@example.com',
      phoneNumber: '+1234567890',
    },
    createdAt: '2024-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z',
  };

  const ineligibleAssessment = {
    userId: 'user-ineligible-789',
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

  beforeAll(async () => {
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
      controllers: [DoctorController, ComplaintsController],
      providers: [
        DoctorService,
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

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    ticketsService.updateVerdict.mockResolvedValue(undefined);
    communicationsService.sendTicketCreatedNotifications.mockResolvedValue([]);
  });

  describe('End-to-End Workflow: Eligible Customer Journey', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockImplementation((ticketId) => {
        if (ticketId === 'ticket-eligible-123') {
          return Promise.resolve(eligibleTicket);
        }
        return Promise.resolve(null);
      });

      eligibilityService.checkEligibility.mockImplementation((userId) => {
        if (userId === 'user-eligible-456') {
          return Promise.resolve(eligibleAssessment);
        }
        return Promise.resolve(ineligibleAssessment);
      });
    });

    it('should complete full eligible customer workflow: Doctor → Approved → Communications', async () => {
      // Step 1: Doctor reviews eligible ticket
      const doctorResponse = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-eligible-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Customer meets all eligibility criteria. Approved for full refund.',
            prescribeFreeKit: false,
            followUpRequired: false,
          },
        })
        .expect(201);

      expect(doctorResponse.body.data.verdict).toBe(DoctorVerdict.APPROVED);
      expect(doctorResponse.body.data.refundAmount).toBeGreaterThan(0);

      // Step 2: Verify eligibility checklist was generated
      const checklistResponse = await request(app.getHttpServer())
        .get('/doctor/checklist/ticket-eligible-123')
        .expect(200);

      expect(checklistResponse.body.data.overallEligible).toBe(true);
      expect(checklistResponse.body.data.criteria.noPreviousRefund).toBe(true);

      // Step 3: Verify ticket summary shows positive outcome
      const summaryResponse = await request(app.getHttpServer())
        .get('/doctor/summary/ticket-eligible-123')
        .expect(200);

      expect(summaryResponse.body.data.eligibilityStatus.eligible).toBe(true);
      expect(summaryResponse.body.data.recommendedAction).toBe('APPROVE_REFUND');

      // Step 4: Validate verdict meets business rules
      const validationResponse = await request(app.getHttpServer())
        .post('/doctor/validate')
        .send({
          ticketId: 'ticket-eligible-123',
          verdict: DoctorVerdict.APPROVED,
          comments: 'Meets all criteria',
        })
        .expect(200);

      expect(validationResponse.body.data.valid).toBe(true);
      expect(validationResponse.body.data.errors).toHaveLength(0);

      // Step 5: Verify consultation history is properly recorded
      const historyResponse = await request(app.getHttpServer())
        .get('/doctor/history/ticket-eligible-123')
        .expect(200);

      expect(historyResponse.body.data).toHaveLength(1);
      expect(historyResponse.body.data[0].verdict).toBe(DoctorVerdict.APPROVED);

      // Verify service interactions
      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-eligible-123');
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith('user-eligible-456');
      expect(ticketsService.updateVerdict).toHaveBeenCalledWith('ticket-eligible-123', {
        doctorVerdict: DoctorVerdict.APPROVED,
        doctorComments: 'Customer meets all eligibility criteria. Approved for full refund.',
        updatedBy: 'DOCTOR',
      });
    });

    it('should handle doctor prescription with follow-up in eligible customer workflow', async () => {
      const followUpDate = new Date('2024-02-15T10:00:00.000Z');

      const doctorResponse = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-eligible-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
            comments: 'Customer needs additional treatment before refund consideration',
            prescribeFreeKit: true,
            freeKitQuantity: 2,
            followUpRequired: true,
            followUpDate: followUpDate.toISOString(),
          },
        })
        .expect(201);

      expect(doctorResponse.body.data).toMatchObject({
        verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
        freeKitPrescribed: true,
        freeKitDetails: {
          quantity: 2,
          type: 'Standard Kit',
          duration: 4,
        },
        followUpScheduled: true,
      });

      // Verify proper business logic application
      expect(doctorResponse.body.data.refundAmount).toBe(0); // No immediate refund
      expect(doctorResponse.body.data.nextSteps).toContain('Schedule follow-up consultation');
    });
  });

  describe('End-to-End Workflow: Ineligible Customer Journey', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockImplementation((ticketId) => {
        if (ticketId === 'ticket-ineligible-456') {
          return Promise.resolve(ineligibleTicket);
        }
        return Promise.resolve(null);
      });

      eligibilityService.checkEligibility.mockImplementation((userId) => {
        if (userId === 'user-ineligible-789') {
          return Promise.resolve(ineligibleAssessment);
        }
        return Promise.resolve(eligibleAssessment);
      });
    });

    it('should complete full ineligible customer workflow: Complaints → Free Kit → Communications', async () => {
      // Step 1: Complaints team reviews ineligible ticket
      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/review/ticket-ineligible-456')
        .send({
          decision: ComplaintsDecision.PROVIDE_FREE_KIT,
          comments: 'Customer ineligible for refund but offering free kit as goodwill gesture',
          freeKitOffer: {
            quantity: 2,
            duration: 6,
            kitType: 'Standard Kit',
          },
        })
        .expect(201);

      expect(complaintsResponse.body.data.decision).toBe(ComplaintsDecision.PROVIDE_FREE_KIT);
      expect(complaintsResponse.body.data.freeKitOffered).toBe(true);
      expect(complaintsResponse.body.data.freeKitDetails.quantity).toBe(2);
      expect(complaintsResponse.body.data.customerSatisfactionScore).toBeGreaterThan(3);

      // Step 2: Verify consultation history is properly recorded
      const historyResponse = await request(app.getHttpServer())
        .get('/complaints/history/ticket-ineligible-456')
        .expect(200);

      expect(historyResponse.body.data).toHaveLength(1);
      expect(historyResponse.body.data[0]).toMatchObject({
        ticketId: 'ticket-ineligible-456',
        consultationType: ConsultationType.COMPLAINTS,
        verdict: ComplaintsDecision.PROVIDE_FREE_KIT,
        consultantName: 'Complaints Agent',
      });

      // Verify service interactions
      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-ineligible-456');
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith('user-ineligible-789');
      expect(ticketsService.updateVerdict).toHaveBeenCalledWith('ticket-ineligible-456', {
        complaintsVerdict: ComplaintsDecision.PROVIDE_FREE_KIT,
        complaintsComments: 'Customer ineligible for refund but offering free kit as goodwill gesture',
        updatedBy: 'COMPLAINTS',
      });
    });

    it('should handle escalation workflow for complex ineligible cases', async () => {
      // Step 1: Initial complaints review with escalation
      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/review/ticket-ineligible-456')
        .send({
          decision: ComplaintsDecision.ESCALATE_TO_SENIOR,
          comments: 'Complex case with multiple previous interactions requiring senior review',
          escalationReason: EscalationReason.COMPLEX_CASE,
        })
        .expect(201);

      expect(complaintsResponse.body.data.decision).toBe(ComplaintsDecision.ESCALATE_TO_SENIOR);
      expect(complaintsResponse.body.data.escalated).toBe(true);

      // Step 2: Explicit escalation call
      const escalationResponse = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send({
          ticketId: 'ticket-ineligible-456',
          escalationReason: EscalationReason.COMPLEX_CASE,
        })
        .expect(201);

      expect(escalationResponse.body.data).toMatchObject({
        ticketId: 'ticket-ineligible-456',
        escalatedTo: 'Senior Complaints Team',
        escalationLevel: 1,
        reason: EscalationReason.COMPLEX_CASE,
        priority: 'MEDIUM',
      });

      // Verify multiple service calls for escalation workflow
      expect(ticketsService.getTicketById).toHaveBeenCalledTimes(2);
      expect(ticketsService.updateVerdict).toHaveBeenCalledTimes(2);
    });
  });

  describe('Cross-Module Workflow: Doctor → Complaints Handoff', () => {
    it('should handle workflow where doctor rejects but forwards to complaints', async () => {
      // Setup: Ticket initially assigned to doctor but customer is ineligible
      ticketsService.getTicketById.mockImplementation((ticketId) => {
        if (ticketId === 'ticket-handoff-789') {
          return Promise.resolve({
            ...ineligibleTicket,
            id: 'ticket-handoff-789',
            userId: 'user-handoff-999',
            status: 'PENDING_DOCTOR_REVIEW', // Initially with doctor
          });
        }
        return Promise.resolve(null);
      });

      eligibilityService.checkEligibility.mockImplementation((userId) => {
        if (userId === 'user-handoff-999') {
          return Promise.resolve(ineligibleAssessment);
        }
        return Promise.resolve(eligibleAssessment);
      });

      // Step 1: Doctor reviews and finds customer ineligible
      const doctorResponse = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-handoff-789')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.REJECTED,
            comments: 'Customer does not meet medical eligibility criteria. Referring to complaints for alternative solutions.',
            prescribeFreeKit: false,
          },
        })
        .expect(201);

      expect(doctorResponse.body.data.verdict).toBe(DoctorVerdict.REJECTED);
      expect(doctorResponse.body.data.refundAmount).toBe(0);

      // Step 2: Update ticket status to complaints (simulated)
      const updatedTicket = {
        ...ineligibleTicket,
        id: 'ticket-handoff-789',
        userId: 'user-handoff-999',
        status: 'PENDING_COMPLAINTS_REVIEW',
      };

      ticketsService.getTicketById.mockImplementation((ticketId) => {
        if (ticketId === 'ticket-handoff-789') {
          return Promise.resolve(updatedTicket);
        }
        return Promise.resolve(null);
      });

      // Step 3: Complaints team takes over and provides alternative solution
      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/review/ticket-handoff-789')
        .send({
          decision: ComplaintsDecision.PROVIDE_FREE_KIT,
          comments: 'Following doctor rejection, offering free kit as alternative resolution',
          freeKitOffer: {
            quantity: 1,
            duration: 4,
            kitType: 'Standard Kit',
          },
        })
        .expect(201);

      expect(complaintsResponse.body.data.decision).toBe(ComplaintsDecision.PROVIDE_FREE_KIT);
      expect(complaintsResponse.body.data.freeKitOffered).toBe(true);

      // Step 4: Verify both consultations in history
      const doctorHistoryResponse = await request(app.getHttpServer())
        .get('/doctor/history/ticket-handoff-789')
        .expect(200);

      const complaintsHistoryResponse = await request(app.getHttpServer())
        .get('/complaints/history/ticket-handoff-789')
        .expect(200);

      // Both modules should have consultation records
      expect(doctorHistoryResponse.body.data).toHaveLength(1);
      expect(complaintsHistoryResponse.body.data).toHaveLength(1);

      expect(doctorHistoryResponse.body.data[0].verdict).toBe(DoctorVerdict.REJECTED);
      expect(complaintsHistoryResponse.body.data[0].verdict).toBe(ComplaintsDecision.PROVIDE_FREE_KIT);
    });
  });

  describe('Special Cases and Legal Threats Integration', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue({
        ...ineligibleTicket,
        id: 'ticket-legal-threat-123',
        userId: 'user-legal-456',
        priority: 'URGENT',
      });

      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);
    });

    it('should handle legal threat workflow with escalation and special case handling', async () => {
      // Step 1: Complaints identifies legal threat
      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/review/ticket-legal-threat-123')
        .send({
          decision: ComplaintsDecision.ESCALATE_TO_SENIOR,
          comments: 'Customer threatens legal action and mentions lawsuit. Immediate escalation required.',
          escalationReason: EscalationReason.LEGAL_THREAT,
        })
        .expect(201);

      expect(complaintsResponse.body.data.escalated).toBe(true);
      expect(complaintsResponse.body.data.specialCaseHandling).toBe(true);

      // Step 2: Explicit special case handling
      const specialCaseResponse = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send({
          ticketId: 'ticket-legal-threat-123',
          caseType: SpecialCaseType.LEGAL_THREAT,
        })
        .expect(201);

      expect(specialCaseResponse.body.data).toMatchObject({
        ticketId: 'ticket-legal-threat-123',
        caseType: SpecialCaseType.LEGAL_THREAT,
        escalationRequired: true,
        immediateActions: expect.arrayContaining([
          'Preserve all communication records',
          'Alert legal department',
        ]),
        restrictions: expect.arrayContaining([
          'No direct customer communication without legal approval',
        ]),
      });

      // Step 3: High-priority escalation
      const escalationResponse = await request(app.getHttpServer())
        .post('/complaints/escalate')
        .send({
          ticketId: 'ticket-legal-threat-123',
          escalationReason: EscalationReason.LEGAL_THREAT,
        })
        .expect(201);

      expect(escalationResponse.body.data).toMatchObject({
        escalatedTo: 'Legal Department',
        escalationLevel: 3, // Highest level
        priority: 'URGENT',
      });

      // Verify comprehensive audit trail
      const historyResponse = await request(app.getHttpServer())
        .get('/complaints/history/ticket-legal-threat-123')
        .expect(200);

      expect(historyResponse.body.data).toHaveLength(1);
      expect(historyResponse.body.data[0].comments).toContain('legal action');
    });
  });

  describe('VIP Customer Cross-Module Integration', () => {
    beforeEach(() => {
      const vipTicket = {
        ...eligibleTicket,
        id: 'ticket-vip-789',
        userId: 'user-vip-123',
        customerData: {
          ...eligibleTicket.customerData,
          name: 'VIP Customer',
          email: 'vip@example.com',
          tier: 'VIP',
        },
        priority: 'HIGH',
      };

      ticketsService.getTicketById.mockResolvedValue(vipTicket);
      eligibilityService.checkEligibility.mockResolvedValue(eligibleAssessment);
    });

    it('should provide premium service for VIP customers across both modules', async () => {
      // Step 1: Doctor consultation for VIP (even if eligible, might get premium treatment)
      const doctorResponse = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-vip-789')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'VIP customer approved for premium refund with expedited processing',
            prescribeFreeKit: true, // Additional gesture
            freeKitQuantity: 1,
          },
        })
        .expect(201);

      expect(doctorResponse.body.data.verdict).toBe(DoctorVerdict.APPROVED);
      expect(doctorResponse.body.data.freeKitPrescribed).toBe(true);

      // Step 2: If routed to complaints, should get VIP treatment
      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/special-case')
        .send({
          ticketId: 'ticket-vip-789',
          caseType: SpecialCaseType.VIP_CUSTOMER,
        })
        .expect(201);

      expect(complaintsResponse.body.data).toMatchObject({
        caseType: SpecialCaseType.VIP_CUSTOMER,
        escalationRequired: false, // VIPs get handled directly
        immediateActions: expect.arrayContaining([
          'Assign VIP support manager',
          'Expedite processing',
        ]),
      });

      // VIP customers should have dedicated handling protocols
      expect(complaintsResponse.body.data.immediateActions).toContain('Assign VIP support manager');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle service failures gracefully across modules', async () => {
      ticketsService.getTicketById.mockResolvedValue(eligibleTicket);
      eligibilityService.checkEligibility.mockRejectedValue(new Error('Eligibility service unavailable'));

      // Doctor module should handle eligibility service failure
      const doctorResponse = await request(app.getHttpServer())
        .post('/doctor/consult/ticket-eligible-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'Test with service failure',
          },
        })
        .expect(500);

      expect(doctorResponse.body.success).toBe(false);
      expect(doctorResponse.body.message).toBe('Error processing doctor consultation');

      // Reset mocks
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);
      ticketsService.getTicketById.mockResolvedValue(ineligibleTicket);

      // Complaints module should also handle the same service failure
      eligibilityService.checkEligibility.mockRejectedValue(new Error('Eligibility service unavailable'));

      const complaintsResponse = await request(app.getHttpServer())
        .post('/complaints/review/ticket-ineligible-456')
        .send({
          decision: ComplaintsDecision.PROVIDE_FREE_KIT,
          comments: 'Test with service failure',
          freeKitOffer: {
            quantity: 1,
            duration: 4,
            kitType: 'Standard Kit',
          },
        })
        .expect(500);

      expect(complaintsResponse.body.success).toBe(false);
      expect(complaintsResponse.body.message).toBe('Error processing complaints review');
    });

    it('should maintain data consistency across module interactions', async () => {
      ticketsService.getTicketById.mockResolvedValue(eligibleTicket);
      eligibilityService.checkEligibility.mockResolvedValue(eligibleAssessment);

      // Multiple consultations should maintain consistent data
      await request(app.getHttpServer())
        .post('/doctor/consult/ticket-eligible-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.APPROVED,
            comments: 'First consultation',
          },
        })
        .expect(201);

      // Second consultation should see the first one in history
      await request(app.getHttpServer())
        .post('/doctor/consult/ticket-eligible-123')
        .send({
          doctorInput: {
            verdict: DoctorVerdict.REQUIRES_FURTHER_CONSULTATION,
            comments: 'Second consultation after review',
          },
        })
        .expect(201);

      const historyResponse = await request(app.getHttpServer())
        .get('/doctor/history/ticket-eligible-123')
        .expect(200);

      // Should have both consultations in chronological order
      expect(historyResponse.body.data).toHaveLength(2);
      expect(historyResponse.body.data[0].comments).toBe('First consultation');
      expect(historyResponse.body.data[1].comments).toBe('Second consultation after review');
    });

    it('should validate cross-module business rules', async () => {
      // Test that doctor approval is validated properly
      ticketsService.getTicketById.mockResolvedValue(eligibleTicket);
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment); // Ineligible but trying to approve

      const validationResponse = await request(app.getHttpServer())
        .post('/doctor/validate')
        .send({
          ticketId: 'ticket-eligible-123',
          verdict: DoctorVerdict.APPROVED,
          comments: 'Attempting to approve ineligible customer',
        })
        .expect(200);

      expect(validationResponse.body.data.valid).toBe(false);
      expect(validationResponse.body.data.errors).toContain(
        'Cannot approve refund for ineligible user without override'
      );
    });
  });
});
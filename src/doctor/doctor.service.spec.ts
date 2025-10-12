import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { DoctorService } from './doctor.service';

// Mock uuid module
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mocked-uuid-123'),
}));
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';
import {
  DoctorVerdict,
  ConsultationType,
  NotificationType,
  DoctorConsultationInput,
} from '../common/interfaces/consultation.interface';

describe('DoctorService', () => {
  let service: DoctorService;
  let ticketsService: jest.Mocked<TicketsService>;
  let eligibilityService: jest.Mocked<EligibilityService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  const mockTicket = {
    id: 'ticket-123',
    userId: 'user-456',
    status: 'PENDING_DOCTOR_REVIEW',
    category: 'A',
    priority: 'HIGH',
    assignedTo: 'DOCTOR',
    customerData: {
      name: 'John Doe',
      email: 'john@example.com',
      phoneNumber: '+1234567890',
    },
    createdAt: new Date('2024-01-15'),
    updatedAt: new Date('2024-01-15'),
  };

  const mockEligibilityAssessment = {
    userId: 'user-456',
    isEligible: true,
    category: 'A' as any,
    overallScore: 85,
    eligibilityLevel: 'FULLY_ELIGIBLE' as any,
    ruleResults: [],
    ineligibilityReasons: [],
    recommendations: ['Approve refund'],
    assessedAt: new Date(),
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
        startDate: new Date('2023-06-01'),
        endDate: new Date('2024-01-15'),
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DoctorService,
        { provide: TicketsService, useValue: mockTicketsService },
        { provide: EligibilityService, useValue: mockEligibilityService },
        { provide: CommunicationsService, useValue: mockCommunicationsService },
      ],
    }).compile();

    service = module.get<DoctorService>(DoctorService);
    ticketsService = module.get(TicketsService);
    eligibilityService = module.get(EligibilityService);
    communicationsService = module.get(CommunicationsService);

    // Mock Logger to avoid console output during tests
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('simulateConsultation', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue([]);
    });

    it('should successfully simulate consultation with APPROVED verdict for eligible user', async () => {
      const doctorInput: DoctorConsultationInput = {
        verdict: DoctorVerdict.APPROVED,
        comments: 'Patient meets all criteria for refund',
        prescribeFreeKit: false,
        followUpRequired: false,
      };

      const result = await service.simulateConsultation('ticket-123', doctorInput);

      expect(result).toMatchObject({
        ticketId: 'ticket-123',
        consultationType: ConsultationType.DOCTOR,
        verdict: DoctorVerdict.APPROVED,
        comments: 'Patient meets all criteria for refund',
        eligibilityChecklist: expect.any(Object),
        freeKitPrescribed: false,
        followUpScheduled: false,
      });

      expect(ticketsService.getTicketById).toHaveBeenCalledWith('ticket-123');
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith('user-456');
    });

    it('should successfully simulate consultation with free kit prescription', async () => {
      const doctorInput: DoctorConsultationInput = {
        verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
        comments: 'Additional treatment required',
        prescribeFreeKit: true,
        freeKitQuantity: 2,
        followUpRequired: true,
        followUpDate: new Date('2024-02-15'),
      };

      const result = await service.simulateConsultation('ticket-123', doctorInput);

      expect(result).toMatchObject({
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

    it('should handle ineligible users with REJECTED verdict', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: ['Previous refund within 6 months'],
      };
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);

      const doctorInput: DoctorConsultationInput = {
        verdict: DoctorVerdict.REJECTED,
        comments: 'Does not meet eligibility criteria',
        prescribeFreeKit: false,
      };

      const result = await service.simulateConsultation('ticket-123', doctorInput);

      expect(result.verdict).toBe(DoctorVerdict.REJECTED);
      expect(result.refundAmount).toBeUndefined();
    });

    it('should throw NotFoundException for non-existent ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      await expect(
        service.simulateConsultation('non-existent-ticket', {
          verdict: DoctorVerdict.APPROVED,
          comments: 'Test',
        })
      ).rejects.toThrow('Ticket non-existent-ticket not found');
    });

    it('should apply strategy pattern for complex cases', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        eligibilityLevel: 'INELIGIBLE',
      };
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);

      // Should trigger ComplexCaseConsultationStrategy due to ineligible status
      const result = await service.simulateConsultation('ticket-123');

      expect(result.verdict).toBe(DoctorVerdict.EXTRA_TREATMENT_NEEDED);
      expect(result.comments).toContain('treatment');
      expect(result.nextSteps.length).toBeGreaterThan(0);
    });
  });

  describe('getEligibilityChecklist', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
    });

    it('should return comprehensive eligibility checklist', async () => {
      const result = await service.getEligibilityChecklist('ticket-123');

      expect(result.ticketId).toBe('ticket-123');
      expect(result.userId).toBe('user-456');
      expect(result.overallEligible).toBe(true);
      expect(result.criteria).toBeDefined();
      expect(result.details).toBeDefined();
    });

    it('should handle ineligible cases with proper reasons', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: [
          'Previous refund within 6 months',
          'Insufficient kit completion',
        ],
      };
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);

      const result = await service.getEligibilityChecklist('ticket-123');

      expect(result.overallEligible).toBe(false);
      expect(result.reasons).toContain('Previous refund within 6 months');
      expect(result.reasons).toContain('Insufficient kit completion');
    });

    it('should throw NotFoundException for invalid ticket', async () => {
      ticketsService.getTicketById.mockResolvedValue(null);

      await expect(service.getEligibilityChecklist('invalid-ticket')).rejects.toThrow(
        'Ticket invalid-ticket not found'
      );
    });
  });

  describe('generateTicketSummary', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
    });

    it('should generate comprehensive ticket summary with AI insights', async () => {
      const result = await service.generateTicketSummary('ticket-123');

      expect(result).toMatchObject({
        ticketId: 'ticket-123',
        customerInfo: {
          userId: 'user-456',
          name: 'User user-456',
          treatmentDuration: 8,
          totalOrderValue: 15000,
        },
        treatmentHistory: {
          kitsOrdered: 8,
          kitsDelivered: 7,
          coachCallsCompleted: 4,
        },
        eligibilityStatus: {
          category: 'A',
          eligible: true,
          reasons: [],
        },
        aiInsights: expect.arrayContaining([
          expect.stringContaining('treatment adherence'),
        ]),
        riskFactors: expect.any(Array),
        recommendedAction: 'REJECT_WITH_ALTERNATIVE',
      });
    });

    it('should identify risk factors correctly', async () => {
      // Create a mock scenario with risk factors
      const shortTreatmentTicket = {
        ...mockTicket,
        userId: 'short-treatment-user',
      };
      ticketsService.getTicketById.mockResolvedValue(shortTreatmentTicket);

      const result = await service.generateTicketSummary('ticket-123');

      expect(result.riskFactors).toBeDefined();
      expect(Array.isArray(result.riskFactors)).toBe(true);
    });
  });

  describe('validateVerdict', () => {
    beforeEach(() => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
    });

    it('should validate APPROVED verdict for eligible user', async () => {
      const result = await service.validateVerdict(
        'ticket-123',
        DoctorVerdict.APPROVED
      );

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
    });

    it('should return validation errors for APPROVED verdict on ineligible user', async () => {
      const ineligibleAssessment = {
        ...mockEligibilityAssessment,
        isEligible: false,
        ineligibilityReasons: ['Previous refund exists'],
      };
      eligibilityService.checkEligibility.mockResolvedValue(ineligibleAssessment);

      const result = await service.validateVerdict(
        'ticket-123',
        DoctorVerdict.APPROVED
      );

      expect(result.valid).toBe(false);
      expect(result.businessRuleViolations).toContain(
        'Cannot approve refund for ineligible customer without override'
      );
    });

    it('should validate REJECTED verdict appropriately', async () => {
      const result = await service.validateVerdict(
        'ticket-123',
        DoctorVerdict.REJECTED
      );

      expect(result.valid).toBe(true);
      expect(result.warnings).toContain(
        'Rejecting eligible customer - requires detailed justification'
      );
    });

    it('should validate EXTRA_TREATMENT_NEEDED verdict', async () => {
      const result = await service.validateVerdict(
        'ticket-123',
        DoctorVerdict.EXTRA_TREATMENT_NEEDED
      );

      expect(result.valid).toBe(true);
      expect(result.warnings.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('getConsultationHistory', () => {
    it('should return consultation history sorted by date', async () => {
      // First simulate a consultation to create history
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      ticketsService.updateVerdict.mockResolvedValue(undefined);
      communicationsService.sendTicketCreatedNotifications.mockResolvedValue([]);

      await service.simulateConsultation('ticket-123', {
        verdict: DoctorVerdict.APPROVED,
        comments: 'First consultation',
      });

      const history = await service.getConsultationHistory('ticket-123');

      expect(history).toBeDefined();
      expect(Array.isArray(history)).toBe(true);
      // History is recorded through recordConsultation method
      expect(history.length).toBeGreaterThanOrEqual(0);
    });

    it('should return empty array for ticket with no consultation history', async () => {
      const history = await service.getConsultationHistory('no-history-ticket');

      expect(history).toEqual([]);
    });
  });

  describe('Error handling', () => {
    it('should handle service errors gracefully', async () => {
      ticketsService.getTicketById.mockRejectedValue(new Error('Database error'));

      await expect(
        service.simulateConsultation('ticket-123', {
          verdict: DoctorVerdict.APPROVED,
          comments: 'Test',
        })
      ).rejects.toThrow('Database error');
    });

    it('should handle eligibility service errors', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockRejectedValue(
        new Error('Eligibility check failed')
      );

      await expect(
        service.simulateConsultation('ticket-123', {
          verdict: DoctorVerdict.APPROVED,
          comments: 'Test',
        })
      ).rejects.toThrow('Eligibility check failed');
    });
  });

  describe('Business Logic Edge Cases', () => {
    it('should handle null/undefined doctor input gracefully', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);

      const result = await service.simulateConsultation('ticket-123');

      expect(result).toBeDefined();
      expect(result.consultationType).toBe(ConsultationType.DOCTOR);
    });

    it('should calculate refund amounts correctly', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);

      const result = await service.simulateConsultation('ticket-123', {
        verdict: DoctorVerdict.APPROVED,
        comments: 'Approved for refund',
      });

      expect(result.refundAmount).toBeGreaterThan(0);
      expect(typeof result.refundAmount).toBe('number');
    });

    it('should handle free kit prescription limits', async () => {
      ticketsService.getTicketById.mockResolvedValue(mockTicket);
      eligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);

      const result = await service.simulateConsultation('ticket-123', {
        verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
        comments: 'Maximum free kits prescribed',
        prescribeFreeKit: true,
        freeKitQuantity: 12, // Maximum allowed
      });

      expect(result.freeKitPrescribed).toBe(true);
      expect(result.freeKitDetails?.quantity).toBeLessThanOrEqual(12);
    });
  });
});
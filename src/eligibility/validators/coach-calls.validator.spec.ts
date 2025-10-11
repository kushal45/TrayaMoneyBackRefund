import { Test, TestingModule } from '@nestjs/testing';
import { CoachCallsRule } from './coach-calls.validator';
import {
  EligibilityContext,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

describe('CoachCallsRule', () => {
  let validator: CoachCallsRule;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CoachCallsRule],
    }).compile();

    validator = module.get<CoachCallsRule>(CoachCallsRule);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Rule Properties', () => {
    it('should have correct rule properties', () => {
      expect(validator.ruleName).toBe('Coach Calls Check');
      expect(validator.ruleType).toBe(EligibilityRuleType.COACH_CALLS);
      expect(validator.priority).toBe(3);
      expect(validator.weight).toBe(15);
      expect(validator.isCritical).toBe(true);
    });
  });

  describe('Positive Cases - User Should Pass', () => {
    it('should pass when user has exactly minimum required calls', async () => {
      const context: EligibilityContext = {
        userId: 'user-001',
        user: {
          id: 'user-001',
          name: 'Minimum Calls User',
          email: 'minimum@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 35,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.message).toContain('3 completed coach calls');
      expect(result.details?.actualCallCount).toBe(3);
      expect(result.details?.minimumRequired).toBe(3);
      expect(result.details?.callDeficit).toBe(0);
    });

    it('should pass when user has more than minimum required calls', async () => {
      const context: EligibilityContext = {
        userId: 'user-002',
        user: {
          id: 'user-002',
          name: 'Excess Calls User',
          email: 'excess@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 6,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-09-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 35,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-004',
            callDate: new Date('2024-04-15'),
            duration: 40,
            status: 'COMPLETED',
            coachName: 'Dr. Brown',
          },
          {
            id: 'call-005',
            callDate: new Date('2024-05-15'),
            duration: 28,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-006',
            callDate: new Date('2024-06-15'),
            duration: 32,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.message).toContain('6 completed coach calls');
      expect(result.details?.actualCallCount).toBe(6);
      expect(result.details?.callDetails).toHaveLength(6);
    });

    it('should pass despite failed/cancelled calls if completed calls meet requirement', async () => {
      const context: EligibilityContext = {
        userId: 'user-003',
        user: {
          id: 'user-003',
          name: 'Mixed Status User',
          email: 'mixed@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 0,
            status: 'CANCELLED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-004',
            callDate: new Date('2024-04-15'),
            duration: 0,
            status: 'NO_SHOW',
            coachName: 'Dr. Brown',
          },
          {
            id: 'call-005',
            callDate: new Date('2024-05-15'),
            duration: 35,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-006',
            callDate: new Date('2024-05-20'),
            duration: 40,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.details?.actualCallCount).toBe(4); // Only completed calls count
    });
  });

  describe('Negative Cases - User Should Fail', () => {
    it('should fail when user has no completed calls', async () => {
      const context: EligibilityContext = {
        userId: 'user-004',
        user: {
          id: 'user-004',
          name: 'No Calls User',
          email: 'nocalls@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 0,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(0);
      expect(result.message).toContain('only 0 completed coach calls');
      expect(result.details?.callDeficit).toBe(3);
    });

    it('should fail when user has insufficient completed calls', async () => {
      const context: EligibilityContext = {
        userId: 'user-005',
        user: {
          id: 'user-005',
          name: 'Insufficient Calls User',
          email: 'insufficient@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 2,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBeGreaterThan(0);
      expect(result.score).toBeLessThan(100);
      expect(result.message).toContain('only 2 completed coach calls');
      expect(result.details?.callDeficit).toBe(1);
    });

    it('should fail when all calls are cancelled or no-show', async () => {
      const context: EligibilityContext = {
        userId: 'user-006',
        user: {
          id: 'user-006',
          name: 'All Failed Calls User',
          email: 'allfailed@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 0,
            status: 'CANCELLED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 0,
            status: 'NO_SHOW',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 0,
            status: 'FAILED',
            coachName: 'Dr. Brown',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(0);
      expect(result.details?.actualCallCount).toBe(0);
      expect(result.details?.userReportedCallCount).toBe(3);
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing coach calls data gracefully', async () => {
      const context: EligibilityContext = {
        userId: 'user-007',
        user: {
          id: 'user-007',
          name: 'No Call Data User',
          email: 'nocalldata@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.actualCallCount).toBe(0);
      expect(result.details?.userReportedCallCount).toBe(3);
    });

    it('should handle calls without coach names', async () => {
      const context: EligibilityContext = {
        userId: 'user-008',
        user: {
          id: 'user-008',
          name: 'Anonymous Coach User',
          email: 'anonymous@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            // coachName: undefined
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            // coachName: undefined
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 35,
            status: 'COMPLETED',
            // coachName: undefined
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.details?.actualCallCount).toBe(3);
    });

    it('should handle calls with zero duration but completed status', async () => {
      const context: EligibilityContext = {
        userId: 'user-009',
        user: {
          id: 'user-009',
          name: 'Zero Duration User',
          email: 'zeroduration@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 0, // Zero duration but completed
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
          {
            id: 'call-003',
            callDate: new Date('2024-03-15'),
            duration: 35,
            status: 'COMPLETED',
            coachName: 'Dr. Brown',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true); // Should still count as completed
      expect(result.details?.actualCallCount).toBe(3);
    });

    it('should handle missing user data gracefully', async () => {
      const context: EligibilityContext = {
        userId: 'user-invalid',
        user: null as unknown as any,
        currentDate: new Date(),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.message).toContain(
        'Validation skipped due to missing data',
      );
    });
  });

  describe('Boundary Conditions', () => {
    it('should handle exactly 2 calls (boundary case)', async () => {
      const context: EligibilityContext = {
        userId: 'user-010',
        user: {
          id: 'user-010',
          name: 'Boundary User',
          email: 'boundary@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 2,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBeCloseTo(53.33, 0); // (2/3) * 100 * 0.8 = 53.33
      expect(result.details?.callDeficit).toBe(1);
    });

    it('should handle 1 call (significant deficit)', async () => {
      const context: EligibilityContext = {
        userId: 'user-011',
        user: {
          id: 'user-011',
          name: 'Single Call User',
          email: 'singlecall@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 1,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBeCloseTo(26.67, 0); // (1/3) * 100 * 0.8 = 26.67
      expect(result.details?.callDeficit).toBe(2);
    });

    it('should handle discrepancy between reported and actual calls', async () => {
      const context: EligibilityContext = {
        userId: 'user-012',
        user: {
          id: 'user-012',
          name: 'Discrepancy User',
          email: 'discrepancy@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5, // User reports 5 calls
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [
          // But only 2 completed calls in system
          {
            id: 'call-001',
            callDate: new Date('2024-01-15'),
            duration: 25,
            status: 'COMPLETED',
            coachName: 'Dr. Smith',
          },
          {
            id: 'call-002',
            callDate: new Date('2024-02-15'),
            duration: 30,
            status: 'COMPLETED',
            coachName: 'Dr. Johnson',
          },
        ],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.actualCallCount).toBe(2);
      expect(result.details?.userReportedCallCount).toBe(5);
    });
  });

  describe('Performance Tests', () => {
    it('should handle large number of coach calls efficiently', async () => {
      const calls = Array.from({ length: 100 }, (_, i) => ({
        id: `call-${i + 1}`,
        callDate: new Date(2024, 0, 1 + i),
        duration: 25 + (i % 15), // Varying durations
        status: i < 50 ? 'COMPLETED' : 'CANCELLED', // Mix of statuses
        coachName: `Dr. Coach${(i % 5) + 1}`,
      }));

      const context: EligibilityContext = {
        userId: 'user-013',
        user: {
          id: 'user-013',
          name: 'Performance Test User',
          email: 'performance@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 12,
          totalCoachCalls: 100,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-12-01'),
        orders: [],
        previousTickets: [],
        coachCalls: calls,
      };

      const startTime = Date.now();
      const result = await validator.validate(context);
      const endTime = Date.now();

      expect(result.passed).toBe(true);
      expect(result.details?.actualCallCount).toBe(50); // Only completed calls
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });
});
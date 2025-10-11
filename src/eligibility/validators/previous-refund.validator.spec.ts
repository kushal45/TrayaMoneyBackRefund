import { Test, TestingModule } from '@nestjs/testing';
import { PreviousRefundRule } from './previous-refund.validator';
import {
  EligibilityContext,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';
import { TicketCategory } from '../../common/enums';

describe('PreviousRefundRule', () => {
  let validator: PreviousRefundRule;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PreviousRefundRule],
    }).compile();

    validator = module.get<PreviousRefundRule>(PreviousRefundRule);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Rule Properties', () => {
    it('should have correct rule properties', () => {
      expect(validator.ruleName).toBe('Previous Refund Check');
      expect(validator.ruleType).toBe(EligibilityRuleType.PREVIOUS_REFUND);
      expect(validator.priority).toBe(1);
      expect(validator.weight).toBe(25);
      expect(validator.isCritical).toBe(true);
    });
  });

  describe('Positive Cases - User Should Pass', () => {
    it('should pass when user has no previous refund', async () => {
      const context: EligibilityContext = {
        userId: 'user-001',
        user: {
          id: 'user-001',
          name: 'Test User',
          email: 'test@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.message).toContain(
        'eligible for their first money-back refund',
      );
      expect(result.details).toEqual({
        hasPreviousRefund: false,
        previousRefundTickets: 0,
        totalRefundReceived: 0,
        recentRejections: 0,
        eligibleForFirstRefund: true,
      });
    });

    it('should pass when user has no previous tickets', async () => {
      const context: EligibilityContext = {
        userId: 'user-002',
        user: {
          id: 'user-002',
          name: 'New User',
          email: 'newuser@example.com',
          treatmentStartDate: new Date('2024-02-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-07-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
    });

    it('should pass when user has only non-refund tickets', async () => {
      const context: EligibilityContext = {
        userId: 'user-003',
        user: {
          id: 'user-003',
          name: 'Inquiry User',
          email: 'inquiry@example.com',
          treatmentStartDate: new Date('2024-03-01'),
          treatmentPeriodMonths: 12,
          totalCoachCalls: 8,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-08-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-001',
            ticketId: 'TKT-001',
            category: TicketCategory.B,
            status: 'RESOLVED',
            createdAt: new Date('2024-07-15'),
            resolvedAt: new Date('2024-07-16'),
            approvedRefundAmount: 0,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
    });
  });

  describe('Negative Cases - User Should Fail', () => {
    it('should fail when user has previous refund flag set', async () => {
      const context: EligibilityContext = {
        userId: 'user-004',
        user: {
          id: 'user-004',
          name: 'Refunded User',
          email: 'refunded@example.com',
          treatmentStartDate: new Date('2023-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: true,
          lastRefundDate: new Date('2023-08-15'),
          totalRefundReceived: 2499,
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
      expect(result.message).toContain('already received a refund of ₹2499');
      expect(result.details?.hasPreviousRefund).toBe(true);
      expect(result.details?.totalRefundReceived).toBe(2499);
    });

    it('should fail when user has approved refund tickets', async () => {
      const approvedRefundDate = new Date('2023-12-15');
      const context: EligibilityContext = {
        userId: 'user-005',
        user: {
          id: 'user-005',
          name: 'Multiple Refunds User',
          email: 'multiple-refunds@example.com',
          treatmentStartDate: new Date('2023-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 8,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-002',
            ticketId: 'TKT-002',
            category: TicketCategory.A,
            status: 'RESOLVED',
            createdAt: new Date('2023-12-10'),
            resolvedAt: approvedRefundDate,
            approvedRefundAmount: 1999,
          },
          {
            id: 'ticket-003',
            ticketId: 'TKT-003',
            category: TicketCategory.A,
            status: 'RESOLVED',
            createdAt: new Date('2023-12-20'),
            resolvedAt: new Date('2023-12-22'),
            approvedRefundAmount: 500,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(0);
      expect(result.message).toContain('2 previous refund(s) totaling ₹2499');
      expect(result.details?.previousRefundTickets).toBe(2);
      expect(result.details?.totalPreviousRefunds).toBe(2499);
      expect(result.details?.refundHistory).toHaveLength(2);
    });

    it('should fail with partial score for recent rejected refund', async () => {
      const rejectedDate = new Date('2024-05-01'); // 31 days ago from current date
      const context: EligibilityContext = {
        userId: 'user-006',
        user: {
          id: 'user-006',
          name: 'Recently Rejected User',
          email: 'recently-rejected@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-004',
            ticketId: 'TKT-004',
            category: TicketCategory.B,
            status: 'REJECTED',
            createdAt: new Date('2024-04-25'),
            resolvedAt: rejectedDate,
            approvedRefundAmount: 0,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBeGreaterThan(0);
      expect(result.score).toBeLessThan(100);
      expect(result.message).toContain('refund request rejected');
      expect(result.details?.daysSinceLastRejection).toBe(31);
      expect(result.details?.recentRejectedTickets).toBe(1);
    });
  });

  describe('Edge Cases', () => {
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

    it('should handle invalid date calculations', async () => {
      const context: EligibilityContext = {
        userId: 'user-007',
        user: {
          id: 'user-007',
          name: 'Invalid Dates User',
          email: 'invalid-dates@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: true,
          lastRefundDate: undefined, // Missing date despite flag being true
          totalRefundReceived: 1500,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.daysSinceLastRefund).toBeNull();
    });

    it('should handle rejected tickets outside 45-day window', async () => {
      const oldRejectedDate = new Date('2024-01-01'); // More than 45 days ago
      const context: EligibilityContext = {
        userId: 'user-008',
        user: {
          id: 'user-008',
          name: 'Old Rejection User',
          email: 'old-rejection@example.com',
          treatmentStartDate: new Date('2023-12-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 8,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-005',
            ticketId: 'TKT-005',
            category: TicketCategory.B,
            status: 'REJECTED',
            createdAt: new Date('2023-12-28'),
            resolvedAt: oldRejectedDate,
            approvedRefundAmount: 0,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true); // Should pass because rejection is old
      expect(result.score).toBe(100);
    });

    it('should handle zero refund amount in resolved tickets', async () => {
      const context: EligibilityContext = {
        userId: 'user-009',
        user: {
          id: 'user-009',
          name: 'Zero Refund User',
          email: 'zero-refund@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-006',
            ticketId: 'TKT-006',
            category: TicketCategory.A,
            status: 'RESOLVED',
            createdAt: new Date('2024-05-15'),
            resolvedAt: new Date('2024-05-16'),
            approvedRefundAmount: 0, // No actual refund amount
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true); // Should pass because no actual refund
      expect(result.score).toBe(100);
    });
  });

  describe('Boundary Conditions', () => {
    it('should handle exactly 45 days since rejection', async () => {
      const rejectedDate = new Date('2024-04-17'); // Exactly 45 days ago
      const context: EligibilityContext = {
        userId: 'user-010',
        user: {
          id: 'user-010',
          name: 'Boundary Test User',
          email: 'boundary-test@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-007',
            ticketId: 'TKT-007',
            category: TicketCategory.B,
            status: 'REJECTED',
            createdAt: new Date('2024-04-15'),
            resolvedAt: rejectedDate,
            approvedRefundAmount: 0,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(75); // Should be exactly at boundary
      expect(result.details?.daysSinceLastRejection).toBe(45);
    });

    it('should handle multiple rejected tickets with different dates', async () => {
      const context: EligibilityContext = {
        userId: 'user-011',
        user: {
          id: 'user-011',
          name: 'Multiple Rejections User',
          email: 'multiple-rejections@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 8,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [
          {
            id: 'ticket-008',
            ticketId: 'TKT-008',
            category: TicketCategory.B,
            status: 'REJECTED',
            createdAt: new Date('2024-01-15'),
            resolvedAt: new Date('2024-01-20'), // Old rejection
            approvedRefundAmount: 0,
          },
          {
            id: 'ticket-009',
            ticketId: 'TKT-009',
            category: TicketCategory.B,
            status: 'REJECTED',
            createdAt: new Date('2024-05-20'),
            resolvedAt: new Date('2024-05-22'), // Recent rejection
            approvedRefundAmount: 0,
          },
        ],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.recentRejectedTickets).toBe(1); // Only recent one counts
      const lastRejectedTicket = result.details?.lastRejectedTicket as Record<
        string,
        any
      >;
      expect(lastRejectedTicket?.ticketId).toBe('TKT-009');
    });
  });

  describe('Performance Tests', () => {
    it('should handle large number of previous tickets efficiently', async () => {
      const tickets = Array.from({ length: 1000 }, (_, i) => ({
        id: `ticket-${i.toString().padStart(3, '0')}`,
        ticketId: `TKT-${i.toString().padStart(3, '0')}`,
        category: TicketCategory.B,
        status: 'RESOLVED' as const,
        createdAt: new Date('2024-01-01'),
        resolvedAt: new Date('2024-01-02'),
        approvedRefundAmount: 0,
      }));

      const context: EligibilityContext = {
        userId: 'user-012',
        user: {
          id: 'user-012',
          name: 'Performance Test User',
          email: 'performance-test@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          lastRefundDate: undefined,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: tickets,
        coachCalls: [],
      };

      const startTime = Date.now();
      const result = await validator.validate(context);
      const endTime = Date.now();

      expect(result.passed).toBe(true);
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });
});
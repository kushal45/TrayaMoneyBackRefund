import { Test, TestingModule } from '@nestjs/testing';
import { KitRequirementsRule } from './kit-requirements.validator';
import {
  EligibilityContext,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

describe('KitRequirementsRule', () => {
  let validator: KitRequirementsRule;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [KitRequirementsRule],
    }).compile();

    validator = module.get<KitRequirementsRule>(KitRequirementsRule);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Rule Properties', () => {
    it('should have correct rule properties', () => {
      expect(validator.ruleName).toBe('Kit Requirements Check');
      expect(validator.ruleType).toBe(EligibilityRuleType.KIT_REQUIREMENTS);
      expect(validator.priority).toBe(2);
      expect(validator.weight).toBe(20);
      expect(validator.isCritical).toBe(true);
    });
  });

  describe('Positive Cases - User Should Pass', () => {
    it('should pass when user has sufficient kits for 5-month treatment', async () => {
      const context: EligibilityContext = {
        userId: 'user-001',
        user: {
          id: 'user-001',
          name: 'Complete User',
          email: 'complete@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-01-15'),
            deliveredAt: new Date('2024-01-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 5,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-002',
            orderNumber: 'ORD-002',
            orderDate: new Date('2024-02-15'),
            deliveredAt: new Date('2024-02-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-003',
            orderNumber: 'ORD-003',
            orderDate: new Date('2024-03-15'),
            deliveredAt: new Date('2024-03-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 6,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-004',
            orderNumber: 'ORD-004',
            orderDate: new Date('2024-04-15'),
            deliveredAt: new Date('2024-04-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 3,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-005',
            orderNumber: 'ORD-005',
            orderDate: new Date('2024-05-15'),
            deliveredAt: new Date('2024-05-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.message).toContain('delivered 5/5 required kits');
      expect(result.details?.requiredKitCount).toBe(5);
      expect(result.details?.deliveredKitCount).toBe(5);
      expect(result.details?.completionPercentage).toBe(100);
    });

    it('should pass when user has excess kits for 8-month treatment', async () => {
      const context: EligibilityContext = {
        userId: 'user-002',
        user: {
          id: 'user-002',
          name: 'Excess Kit User',
          email: 'excess@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 8,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-09-01'),
        orders: Array.from({ length: 10 }, (_, i) => ({
          id: `order-${i + 1}`,
          orderNumber: `ORD-${i + 1}`,
          orderDate: new Date(2024, i, 15),
          deliveredAt: new Date(2024, i, 20),
          totalAmount: 499,
          paymentMethod: 'CARD',
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        })),
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.message).toContain('delivered 10/8 required kits');
      expect(result.details?.completionPercentage).toBeGreaterThan(100);
    });

    it('should pass when user has exactly required kits for 12-month treatment', async () => {
      const context: EligibilityContext = {
        userId: 'user-003',
        user: {
          id: 'user-003',
          name: 'Exact Match User',
          email: 'exact@example.com',
          treatmentStartDate: new Date('2023-01-01'),
          treatmentPeriodMonths: 12,
          totalCoachCalls: 12,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-01-01'),
        orders: Array.from({ length: 12 }, (_, i) => ({
          id: `order-${i + 1}`,
          orderNumber: `ORD-${i + 1}`,
          orderDate: new Date(2023, i, 15),
          deliveredAt: new Date(2023, i, 20),
          totalAmount: 499,
          paymentMethod: 'CARD',
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        })),
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.details?.requiredKitCount).toBe(12);
      expect(result.details?.deliveredKitCount).toBe(12);
    });
  });

  describe('Negative Cases - User Should Fail', () => {
    it('should fail when user has insufficient kits', async () => {
      const context: EligibilityContext = {
        userId: 'user-004',
        user: {
          id: 'user-004',
          name: 'Insufficient User',
          email: 'insufficient@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-01-15'),
            deliveredAt: new Date('2024-01-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-002',
            orderNumber: 'ORD-002',
            orderDate: new Date('2024-02-15'),
            deliveredAt: new Date('2024-02-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 5,
            isValidKit: true,
            items: [],
          },
          // Only 2 kits, need 5
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBeLessThan(100);
      expect(result.message).toContain('missing 3 kits for 5-month treatment');
      expect(result.details?.kitDeficit).toBe(3);
      expect(result.details?.completionPercentage).toBe(40);
    });

    it('should fail when user has no delivered orders', async () => {
      const context: EligibilityContext = {
        userId: 'user-005',
        user: {
          id: 'user-005',
          name: 'No Orders User',
          email: 'noorders@example.com',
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
      expect(result.message).toContain('significant kit deficit');
      expect(result.details?.deliveredKitCount).toBe(0);
      expect(result.details?.kitDeficit).toBe(5);
    });

    it('should fail when orders exist but none are delivered', async () => {
      const context: EligibilityContext = {
        userId: 'user-006',
        user: {
          id: 'user-006',
          name: 'Pending Orders User',
          email: 'pending@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 2,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-05-15'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'PENDING',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-002',
            orderNumber: 'ORD-002',
            orderDate: new Date('2024-05-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'PROCESSING',
            productCount: 5,
            isValidKit: true,
            items: [],
          },
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(0);
      expect(result.details?.deliveredKitCount).toBe(0);
      expect(result.details?.totalOrderCount).toBe(2);
    });

    it('should fail when delivered orders are not valid kits', async () => {
      const context: EligibilityContext = {
        userId: 'user-007',
        user: {
          id: 'user-007',
          name: 'Invalid Kits User',
          email: 'invalidkits@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-01-15'),
            deliveredAt: new Date('2024-01-20'),
            totalAmount: 299,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 2, // Too few products
            isValidKit: false,
            items: [],
          },
          {
            id: 'order-002',
            orderNumber: 'ORD-002',
            orderDate: new Date('2024-02-15'),
            deliveredAt: new Date('2024-02-20'),
            totalAmount: 199,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 1, // Too few products
            isValidKit: false,
            items: [],
          },
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.score).toBe(0);
      expect(result.details?.validKitCount).toBe(0);
      expect(result.details?.totalOrderCount).toBe(2);
    });
  });

  describe('Edge Cases', () => {
    it('should handle mixed valid and invalid kits', async () => {
      const context: EligibilityContext = {
        userId: 'user-008',
        user: {
          id: 'user-008',
          name: 'Mixed Kits User',
          email: 'mixed@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 3,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-01-15'),
            deliveredAt: new Date('2024-01-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
          {
            id: 'order-002',
            orderNumber: 'ORD-002',
            orderDate: new Date('2024-02-15'),
            deliveredAt: new Date('2024-02-20'),
            totalAmount: 199,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 2, // Invalid kit
            isValidKit: false,
            items: [],
          },
          {
            id: 'order-003',
            orderNumber: 'ORD-003',
            orderDate: new Date('2024-03-15'),
            deliveredAt: new Date('2024-03-20'),
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 5,
            isValidKit: true,
            items: [],
          },
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.deliveredKitCount).toBe(2); // Only valid kits count
      expect(result.details?.validKitCount).toBe(2);
      expect(result.details?.totalOrderCount).toBe(3);
      expect(result.details?.kitDeficit).toBe(3); // Need 5, have 2
    });

    it('should handle non-standard treatment periods', async () => {
      const context: EligibilityContext = {
        userId: 'user-009',
        user: {
          id: 'user-009',
          name: 'Non-standard User',
          email: 'nonstandard@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 6, // Non-standard period
          totalCoachCalls: 6,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-07-01'),
        orders: Array.from({ length: 5 }, (_, i) => ({
          id: `order-${i + 1}`,
          orderNumber: `ORD-${i + 1}`,
          orderDate: new Date(2024, i, 15),
          deliveredAt: new Date(2024, i, 20),
          totalAmount: 499,
          paymentMethod: 'CARD',
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        })),
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true); // Should default to 5-kit requirement
      expect(result.details?.requiredKitCount).toBe(5);
      expect(result.details?.deliveredKitCount).toBe(5);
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

    it('should handle orders without delivery dates', async () => {
      const context: EligibilityContext = {
        userId: 'user-010',
        user: {
          id: 'user-010',
          name: 'No Delivery Date User',
          email: 'nodelivery@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 2,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [
          {
            id: 'order-001',
            orderNumber: 'ORD-001',
            orderDate: new Date('2024-01-15'),
            // deliveredAt: undefined,
            totalAmount: 499,
            paymentMethod: 'CARD',
            status: 'DELIVERED',
            productCount: 4,
            isValidKit: true,
            items: [],
          },
        ],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.deliveredKitCount).toBe(0); // Should not count without delivery date
    });
  });

  describe('Boundary Conditions', () => {
    it('should handle exact boundary for partial completion', async () => {
      const context: EligibilityContext = {
        userId: 'user-011',
        user: {
          id: 'user-011',
          name: 'Boundary User',
          email: 'boundary@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 8,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: Array.from({ length: 4 }, (_, i) => ({
          id: `order-${i + 1}`,
          orderNumber: `ORD-${i + 1}`,
          orderDate: new Date(2024, i, 15),
          deliveredAt: new Date(2024, i, 20),
          totalAmount: 499,
          paymentMethod: 'CARD',
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        })),
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(false);
      expect(result.details?.completionPercentage).toBe(50); // 4/8 = 50%
      expect(result.details?.kitDeficit).toBe(4);
    });

    it('should handle very high product count orders', async () => {
      const context: EligibilityContext = {
        userId: 'user-012',
        user: {
          id: 'user-012',
          name: 'High Count User',
          email: 'highcount@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: Array.from({ length: 5 }, (_, i) => ({
          id: `order-${i + 1}`,
          orderNumber: `ORD-${i + 1}`,
          orderDate: new Date(2024, i, 15),
          deliveredAt: new Date(2024, i, 20),
          totalAmount: 999,
          paymentMethod: 'CARD',
          status: 'DELIVERED',
          productCount: 20, // Very high count
          isValidKit: true,
          items: [],
        })),
        previousTickets: [],
        coachCalls: [],
      };

      const result = await validator.validate(context);

      expect(result.passed).toBe(true);
      expect(result.score).toBe(100);
      expect(result.details?.validKitDetails).toHaveLength(5);
    });
  });

  describe('Performance Tests', () => {
    it('should handle large number of orders efficiently', async () => {
      const orders = Array.from({ length: 1000 }, (_, i) => ({
        id: `order-${i + 1}`,
        orderNumber: `ORD-${i + 1}`,
        orderDate: new Date(2024, 0, 1 + i),
        deliveredAt: new Date(2024, 0, 5 + i),
        totalAmount: 499,
        paymentMethod: 'CARD',
        status: 'DELIVERED' as const,
        productCount: 4,
        isValidKit: i < 5, // Only first 5 are valid kits
        items: [],
      }));

      const context: EligibilityContext = {
        userId: 'user-013',
        user: {
          id: 'user-013',
          name: 'Performance Test User',
          email: 'performance@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-12-01'),
        orders,
        previousTickets: [],
        coachCalls: [],
      };

      const startTime = Date.now();
      const result = await validator.validate(context);
      const endTime = Date.now();

      expect(result.passed).toBe(true);
      expect(result.details?.deliveredKitCount).toBe(5);
      expect(result.details?.totalOrderCount).toBe(1000);
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });
});

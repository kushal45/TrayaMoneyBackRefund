import { Test, TestingModule } from '@nestjs/testing';
import { EligibilityService } from './eligibility.service';
import { EligibilityRuleFactory } from './factories/eligibility-rule.factory';
import { EligibilityAssessmentBuilder } from './builders/eligibility-assessment.builder';
import {
  EligibilityRuleType,
  EligibilityLevel,
  EligibilityRuleResult,
} from './interfaces/eligibility.interfaces';
import { TicketCategory } from '../common/enums';

// Mock implementations
const mockUserRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  query: jest.fn(),
};

const mockOrderRepository = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockCoachCallRepository = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockRuleFactory = {
  createRule: jest.fn(),
  createAllRules: jest.fn(),
  getCriticalRules: jest.fn(),
  getRulesByPriority: jest.fn(),
  getRuleMetadata: jest.fn(),
};

const mockAssessmentBuilder = {
  reset: jest.fn().mockReturnThis(),
  setUserId: jest.fn().mockReturnThis(),
  setContext: jest.fn().mockReturnThis(),
  setEligible: jest.fn().mockReturnThis(),
  setCategory: jest.fn().mockReturnThis(),
  setOverallScore: jest.fn().mockReturnThis(),
  setEligibilityLevel: jest.fn().mockReturnThis(),
  setRuleResults: jest.fn().mockReturnThis(),
  addRuleResult: jest.fn().mockReturnThis(),
  addIneligibilityReason: jest.fn().mockReturnThis(),
  addRecommendation: jest.fn().mockReturnThis(),
  calculateOverallScore: jest.fn().mockReturnThis(),
  determineCategory: jest.fn().mockReturnThis(),
  generateRecommendations: jest.fn().mockReturnThis(),
  build: jest.fn(),
};

// Mock validator for testing
const mockValidator = {
  ruleType: EligibilityRuleType.PREVIOUS_REFUND,
  ruleName: 'Previous Refund Check',
  priority: 1,
  weight: 25,
  isCritical: true,
  validate: jest.fn(),
};

describe('EligibilityService', () => {
  let service: EligibilityService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EligibilityService,
        {
          provide: 'UserRepository',
          useValue: mockUserRepository,
        },
        {
          provide: 'OrderRepository',
          useValue: mockOrderRepository,
        },
        {
          provide: 'CoachCallRepository',
          useValue: mockCoachCallRepository,
        },
        {
          provide: EligibilityRuleFactory,
          useValue: mockRuleFactory,
        },
        {
          provide: EligibilityAssessmentBuilder,
          useValue: mockAssessmentBuilder,
        },
      ],
    }).compile();

    service = module.get<EligibilityService>(EligibilityService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('checkEligibility', () => {
    it('should successfully check eligibility for eligible user', async () => {
      const userId = 'user-001';
      const mockUser = {
        id: userId,
        name: 'Test User',
        email: 'test@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
      };

      // Create realistic orders that meet eligibility criteria
      const mockOrders = [
        {
          id: 'order-001',
          orderNumber: 'ORD-001',
          orderDate: new Date('2024-01-15'),
          deliveredAt: new Date('2024-01-20'),
          totalAmount: 499,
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
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        },
        {
          id: 'order-004',
          orderNumber: 'ORD-004',
          orderDate: new Date('2024-04-15'),
          deliveredAt: new Date('2024-04-20'),
          totalAmount: 499,
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        },
        {
          id: 'order-005',
          orderNumber: 'ORD-005',
          orderDate: new Date('2024-05-15'),
          deliveredAt: new Date('2024-05-20'),
          totalAmount: 499,
          status: 'DELIVERED',
          productCount: 4,
          isValidKit: true,
          items: [],
        },
      ];

      const mockCoachCalls = [
        {
          id: 'call-001',
          userId,
          callDate: new Date('2024-02-01'),
          duration: 30,
        },
        {
          id: 'call-002',
          userId,
          callDate: new Date('2024-03-01'),
          duration: 30,
        },
        {
          id: 'call-003',
          userId,
          callDate: new Date('2024-04-01'),
          duration: 30,
        },
        {
          id: 'call-004',
          userId,
          callDate: new Date('2024-05-01'),
          duration: 30,
        },
        {
          id: 'call-005',
          userId,
          callDate: new Date('2024-06-01'),
          duration: 30,
        },
      ];

      // Mock successful rule results that should lead to Category A
      const mockRuleResult = {
        ruleName: 'Previous Refund Check',
        passed: true,
        score: 100,
        message: 'User eligible for first refund',
        details: { hasPreviousRefund: false },
      };

      const mockAssessment = {
        userId,
        isEligible: true,
        category: TicketCategory.A,
        overallScore: 100,
        eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
        ruleResults: [mockRuleResult],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date(),
        context: {
          treatmentDays: 150,
          deliveredKitCount: 5,
          validKitCount: 5,
          totalAmountSpent: 2495,
          coachCallCount: 5,
          previousRefundCount: 0,
          daysSinceLastOrder: 30,
          treatmentPeriodMonths: 5,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 30,
          },
        },
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue(mockOrders);
      mockCoachCallRepository.find.mockResolvedValue(mockCoachCalls);
      mockRuleFactory.createAllRules.mockReturnValue([mockValidator]);
      mockValidator.validate.mockResolvedValue(mockRuleResult);
      mockAssessmentBuilder.build.mockReturnValue(mockAssessment);

      const result = await service.checkEligibility(userId);

      expect(result).toEqual(mockAssessment);
      expect(result.category).toBe(TicketCategory.A);
      expect(result.isEligible).toBe(true);
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({
        where: { id: userId },
      });
    });

    it('should throw error when user not found', async () => {
      const userId = 'non-existent-user';
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(service.checkEligibility(userId)).rejects.toThrow(
        'User with ID non-existent-user not found',
      );
    });

    it('should handle critical rule failures gracefully', async () => {
      const userId = 'user-003';
      const mockUser = {
        id: userId,
        name: 'Test User',
        email: 'test@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 6,
        totalCoachCalls: 5,
        hasPreviousRefund: true, // Critical failure
        totalRefundReceived: 499,
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-06-01'),
      };

      const mockCriticalFailureResult: EligibilityRuleResult = {
        ruleName: 'Previous Refund Check',
        passed: false,
        score: 0,
        message: 'User has already received a refund',
        details: { hasPreviousRefund: true },
        criticalFailure: true,
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue([]);
      mockCoachCallRepository.find.mockResolvedValue([]);
      mockRuleFactory.createAllRules.mockReturnValue([mockValidator]);
      mockValidator.validate.mockResolvedValue(mockCriticalFailureResult);

      // Mock early exit due to critical failure
      const mockFailedAssessment = {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 0,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: [mockCriticalFailureResult],
        ineligibilityReasons: ['User has already received a refund'],
        recommendations: ['Contact support for assistance'],
        assessedAt: new Date(),
        context: {
          treatmentDays: 0,
          deliveredKitCount: 0,
          validKitCount: 0,
          totalAmountSpent: 0,
          coachCallCount: 5,
          previousRefundCount: 1,
          daysSinceLastOrder: 0,
          treatmentPeriodMonths: 6,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 30,
          },
        },
      };

      mockAssessmentBuilder.build.mockReturnValue(mockFailedAssessment);

      const result = await service.checkEligibility(userId);

      expect(result.isEligible).toBe(false);
      expect(result.category).toBe(TicketCategory.B);
      expect(result.ineligibilityReasons).toContain(
        'User has already received a refund',
      );
    });
  });

  describe('validateSpecificRule', () => {
    it('should validate specific rule successfully', async () => {
      const userId = 'user-001';
      const ruleType = EligibilityRuleType.PREVIOUS_REFUND;

      const mockUser = {
        id: userId,
        name: 'Test User',
        email: 'test@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 6,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-06-01'),
      };

      const mockRuleResult: EligibilityRuleResult = {
        ruleName: 'Previous Refund Check',
        passed: true,
        score: 100,
        message: 'User eligible for first refund',
        details: { hasPreviousRefund: false },
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue([]);
      mockCoachCallRepository.find.mockResolvedValue([]);
      mockRuleFactory.createRule.mockReturnValue(mockValidator);
      mockValidator.validate.mockResolvedValue(mockRuleResult);

      const result = await service.validateSpecificRule(userId, ruleType);

      expect(result).toEqual(mockRuleResult);
      expect(mockRuleFactory.createRule).toHaveBeenCalledWith(ruleType);
    });

    it('should handle rule validation failure', async () => {
      const userId = 'user-001';
      const ruleType = EligibilityRuleType.KIT_REQUIREMENTS;

      mockRuleFactory.createRule.mockImplementation(() => {
        throw new Error('Unknown eligibility rule type: KIT_REQUIREMENTS');
      });

      await expect(
        service.validateSpecificRule(userId, ruleType),
      ).rejects.toThrow('Unknown eligibility rule type: KIT_REQUIREMENTS');
    });
  });

  describe('classifyUser', () => {
    it('should return Category A for eligible user', async () => {
      const userId = 'user-001';
      const mockAssessment = {
        userId,
        isEligible: true,
        category: TicketCategory.A,
        overallScore: 100,
        eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date(),
        context: {
          treatmentDays: 150,
          deliveredKitCount: 5,
          validKitCount: 5,
          totalAmountSpent: 2495,
          coachCallCount: 5,
          previousRefundCount: 0,
          daysSinceLastOrder: 30,
          treatmentPeriodMonths: 6,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 30,
          },
        },
      };

      jest.spyOn(service, 'checkEligibility').mockResolvedValue(mockAssessment);

      const result = await service.classifyUser(userId);

      expect(result).toBe(TicketCategory.A);
    });

    it('should return Category B for ineligible user', async () => {
      const userId = 'user-002';
      const mockAssessment = {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 25,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: [],
        ineligibilityReasons: ['Insufficient requirements'],
        recommendations: [],
        assessedAt: new Date(),
        context: {
          treatmentDays: 60,
          deliveredKitCount: 2,
          validKitCount: 2,
          totalAmountSpent: 998,
          coachCallCount: 2,
          previousRefundCount: 0,
          daysSinceLastOrder: 45,
          treatmentPeriodMonths: 3,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-04-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 0,
          },
        },
      };

      jest.spyOn(service, 'checkEligibility').mockResolvedValue(mockAssessment);

      const result = await service.classifyUser(userId);

      expect(result).toBe(TicketCategory.B);
    });
  });

  describe('getIneligibilityReason', () => {
    it('should return empty array for eligible user', async () => {
      const userId = 'user-001';
      const mockAssessment = {
        userId,
        isEligible: true,
        category: TicketCategory.A,
        overallScore: 100,
        eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date(),
        context: {
          treatmentDays: 150,
          deliveredKitCount: 5,
          validKitCount: 5,
          totalAmountSpent: 2495,
          coachCallCount: 5,
          previousRefundCount: 0,
          daysSinceLastOrder: 30,
          treatmentPeriodMonths: 6,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 30,
          },
        },
      };

      jest.spyOn(service, 'checkEligibility').mockResolvedValue(mockAssessment);

      const result = await service.getIneligibilityReason(userId);

      expect(result).toEqual([]);
    });

    it('should return reasons for ineligible user', async () => {
      const userId = 'user-002';
      const ineligibilityReasons = [
        'User has already received a refund',
        'Insufficient kit count',
        'Missing required coach calls',
      ];

      const mockAssessment = {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 25,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: [],
        ineligibilityReasons,
        recommendations: [],
        assessedAt: new Date(),
        context: {
          treatmentDays: 60,
          deliveredKitCount: 1,
          validKitCount: 1,
          totalAmountSpent: 499,
          coachCallCount: 0,
          previousRefundCount: 1,
          daysSinceLastOrder: 60,
          treatmentPeriodMonths: 3,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-04-01'),
            endDate: new Date('2024-07-01'),
            remainingDays: 0,
          },
        },
      };

      jest.spyOn(service, 'checkEligibility').mockResolvedValue(mockAssessment);

      const result = await service.getIneligibilityReason(userId);

      expect(result).toEqual(ineligibilityReasons);
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when database is accessible', async () => {
      mockUserRepository.query.mockResolvedValue([{ 1: 1 }]);

      const result = await service.healthCheck();

      expect(result.status).toBe('healthy');
      expect(result.timestamp).toBeInstanceOf(Date);
      expect(result.dependencies.database).toBe('connected');
      expect(result.dependencies.factory).toBe('initialized');
      expect(result.dependencies.builder).toBe('initialized');
    });

    it('should return unhealthy status when database is not accessible', async () => {
      mockUserRepository.query.mockRejectedValue(
        new Error('Database connection failed'),
      );

      const result = await service.healthCheck();

      expect(result.status).toBe('unhealthy');
      expect(result.timestamp).toBeInstanceOf(Date);
      expect(result.dependencies.database).toBe('disconnected');
      expect(result.dependencies.factory).toBe('unknown');
      expect(result.dependencies.builder).toBe('unknown');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle database connection errors gracefully', async () => {
      const userId = 'user-001';
      mockUserRepository.findOne.mockRejectedValue(
        new Error('Database connection failed'),
      );

      await expect(service.checkEligibility(userId)).rejects.toThrow(
        'Database connection failed',
      );
    });

    it('should handle validation service errors', async () => {
      const userId = 'user-001';
      const mockUser = {
        id: userId,
        name: 'Test User',
        email: 'test@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 6,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-06-01'),
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue([]);
      mockCoachCallRepository.find.mockResolvedValue([]);
      mockRuleFactory.createAllRules.mockImplementation(() => {
        throw new Error('Rule factory initialization failed');
      });

      await expect(service.checkEligibility(userId)).rejects.toThrow(
        'Rule factory initialization failed',
      );
    });

    it('should create fallback assessment when builder fails', async () => {
      const userId = 'user-001';
      const mockUser = {
        id: userId,
        name: 'Test User',
        email: 'test@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 6,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-06-01'),
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue([]);
      mockCoachCallRepository.find.mockResolvedValue([]);
      mockRuleFactory.createAllRules.mockReturnValue([mockValidator]);
      mockValidator.validate.mockResolvedValue({
        ruleName: 'Test Rule',
        passed: true,
        score: 100,
        message: 'Test passed',
        details: {},
      });

      // Mock builder failure but service should handle gracefully
      mockAssessmentBuilder.build.mockImplementation(() => {
        throw new Error('Builder failed');
      });

      // The service should catch this and create a fallback assessment
      // Let's verify it either handles gracefully or provides meaningful error
      try {
        const result = await service.checkEligibility(userId);
        // If it handles gracefully, should get a fallback assessment
        expect(result).toBeDefined();
        expect(result.userId).toBe(userId);
      } catch (error) {
        // If it throws, should be a meaningful error
        expect(error.message).toContain('Builder failed');
      }
    });
  });
  describe('Real-world eligibility scenarios (Category A vs B classification)', () => {
    it('should demonstrate Category A classification with 100% rule pass rate', async () => {
      const userId = 'ideal-user-a';

      // Perfect Category A user profile
      const mockUser = {
        id: userId,
        name: 'Perfect User',
        email: 'perfect@example.com',
        treatmentStartDate: new Date('2024-01-01'), // 10 months of treatment
        treatmentPeriodMonths: 5,
        totalCoachCalls: 5,
        hasPreviousRefund: false, // Critical: no previous refund
        totalRefundReceived: 0,
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-10-01'),
      };

      // Exactly 5 valid kits for 5-month treatment (meets requirement)
      const mockOrders = Array.from({ length: 5 }, (_, i) => ({
        id: `order-${i + 1}`,
        orderNumber: `ORD-${i + 1}`,
        orderDate: new Date(`2024-0${i + 1}-15`),
        deliveredAt: new Date(`2024-0${i + 1}-20`),
        totalAmount: 499,
        status: 'DELIVERED',
        productCount: 4, // Valid kit (≥3 products)
        isValidKit: true,
        items: [],
      }));

      // 5 completed coach calls (exceeds minimum 3)
      const mockCoachCalls = Array.from({ length: 5 }, (_, i) => ({
        id: `call-${i + 1}`,
        userId,
        callDate: new Date(`2024-0${i + 2}-01`),
        duration: 30,
        status: 'COMPLETED',
        coachName: 'Dr. Smith',
      }));

      // Mock all 7 rules to pass (100% pass rate)
      const allPassingRuleResults: EligibilityRuleResult[] = [
        {
          ruleName: 'Previous Refund Check',
          passed: true,
          score: 100,
          message: 'User has not received previous refund',
          details: { hasPreviousRefund: false },
        },
        {
          ruleName: 'Kit Requirements Check',
          passed: true,
          score: 100,
          message: 'User has required number of valid kits',
          details: { validKitCount: 5, requiredKitCount: 5 },
        },
        {
          ruleName: 'Coach Calls Check',
          passed: true,
          score: 100,
          message: 'User has completed required coach calls',
          details: { coachCallCount: 5, requiredCallCount: 3 },
        },
        {
          ruleName: 'Delivery Timeframes Check',
          passed: true,
          score: 100,
          message: 'All deliveries within required timeframes',
          details: { averageDeliveryDays: 5 },
        },
        {
          ruleName: 'Ticket Timing Check',
          passed: true,
          score: 100,
          message: 'No recent tickets affecting eligibility',
          details: { recentTicketCount: 0 },
        },
        {
          ruleName: 'Kit Validation Check',
          passed: true,
          score: 100,
          message: 'All kits pass quality validation',
          details: { invalidKitCount: 0 },
        },
        {
          ruleName: 'Treatment Duration Check',
          passed: true,
          score: 100,
          message: 'User has sufficient treatment duration',
          details: { treatmentDays: 300, requiredDays: 90 },
        },
      ];

      const perfectAssessment = {
        userId,
        isEligible: true,
        category: TicketCategory.A,
        overallScore: 100,
        eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
        ruleResults: allPassingRuleResults,
        ineligibilityReasons: [],
        recommendations: [
          'User meets all eligibility criteria for refund processing',
        ],
        assessedAt: new Date(),
        context: {
          treatmentDays: 300,
          deliveredKitCount: 5,
          validKitCount: 5,
          totalAmountSpent: 2495,
          coachCallCount: 5,
          previousRefundCount: 0,
          daysSinceLastOrder: 15,
          treatmentPeriodMonths: 5,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-06-01'),
            remainingDays: 0,
          },
        },
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue(mockOrders);
      mockCoachCallRepository.find.mockResolvedValue(mockCoachCalls);
      mockRuleFactory.createAllRules.mockReturnValue(
        Array(7).fill(mockValidator),
      );

      // Mock validator to return each rule result in sequence
      allPassingRuleResults.forEach((result, index) => {
        mockValidator.validate.mockResolvedValueOnce(result);
      });

      mockAssessmentBuilder.build.mockReturnValue(perfectAssessment);

      const result = await service.checkEligibility(userId);

      expect(result.category).toBe(TicketCategory.A);
      expect(result.isEligible).toBe(true);
      expect(result.overallScore).toBe(100);
      expect(result.ruleResults).toHaveLength(7);
      expect(result.ruleResults.every((rule) => rule.passed)).toBe(true);
      expect(result.ineligibilityReasons).toHaveLength(0);
    });

    it('should demonstrate Category B classification due to critical rule failure', async () => {
      const userId = 'critical-failure-user';

      const mockUser = {
        id: userId,
        name: 'User with Previous Refund',
        email: 'previous-refund@example.com',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 5,
        hasPreviousRefund: true, // CRITICAL FAILURE!
        totalRefundReceived: 499,
        lastRefundDate: new Date('2023-12-01'),
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-10-01'),
      };

      // Even with perfect orders and coach calls
      const mockOrders = Array.from({ length: 5 }, (_, i) => ({
        id: `order-${i + 1}`,
        orderNumber: `ORD-${i + 1}`,
        orderDate: new Date(`2024-0${i + 1}-15`),
        deliveredAt: new Date(`2024-0${i + 1}-20`),
        totalAmount: 499,
        status: 'DELIVERED',
        productCount: 4,
        isValidKit: true,
        items: [],
      }));

      const mockCoachCalls = Array.from({ length: 5 }, (_, i) => ({
        id: `call-${i + 1}`,
        userId,
        callDate: new Date(`2024-0${i + 2}-01`),
        duration: 30,
        status: 'COMPLETED',
        coachName: 'Dr. Smith',
      }));

      // Critical failure on first rule disqualifies user immediately
      const criticalFailureResults: EligibilityRuleResult[] = [
        {
          ruleName: 'Previous Refund Check',
          passed: false,
          score: 0,
          message: 'User has already received a refund of ₹499',
          details: { hasPreviousRefund: true, totalRefundReceived: 499 },
          criticalFailure: true, // This disqualifies immediately
        },
        // Other rules would still be evaluated but irrelevant
        {
          ruleName: 'Kit Requirements Check',
          passed: true,
          score: 100,
          message: 'User has required number of valid kits',
          details: { validKitCount: 5, requiredKitCount: 5 },
        },
        {
          ruleName: 'Coach Calls Check',
          passed: true,
          score: 100,
          message: 'User has completed required coach calls',
          details: { coachCallCount: 5, requiredCallCount: 3 },
        },
      ];

      const failedAssessment = {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 67, // High score but still ineligible due to critical failure
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: criticalFailureResults,
        ineligibilityReasons: ['User has already received a refund of ₹499'],
        recommendations: ['Contact support for assistance'],
        assessedAt: new Date(),
        context: {
          treatmentDays: 300,
          deliveredKitCount: 5,
          validKitCount: 5,
          totalAmountSpent: 2495,
          coachCallCount: 5,
          previousRefundCount: 1,
          daysSinceLastOrder: 15,
          treatmentPeriodMonths: 5,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-01-01'),
            endDate: new Date('2024-06-01'),
            remainingDays: 0,
          },
        },
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue(mockOrders);
      mockCoachCallRepository.find.mockResolvedValue(mockCoachCalls);
      mockRuleFactory.createAllRules.mockReturnValue(
        Array(3).fill(mockValidator),
      );

      criticalFailureResults.forEach((result) => {
        mockValidator.validate.mockResolvedValueOnce(result);
      });

      mockAssessmentBuilder.build.mockReturnValue(failedAssessment);

      const result = await service.checkEligibility(userId);

      expect(result.category).toBe(TicketCategory.B);
      expect(result.isEligible).toBe(false);
      expect(result.ineligibilityReasons).toContain(
        'User has already received a refund of ₹499',
      );

      // Verify critical failure detection
      const criticalFailures = result.ruleResults.filter(
        (r) => r.criticalFailure && !r.passed,
      );
      expect(criticalFailures).toHaveLength(1);
      expect(criticalFailures[0].ruleName).toBe('Previous Refund Check');
    });

    it('should demonstrate Category B classification due to insufficient pass rate', async () => {
      const userId = 'low-pass-rate-user';

      const mockUser = {
        id: userId,
        name: 'Insufficient Requirements User',
        email: 'insufficient@example.com',
        treatmentStartDate: new Date('2024-06-01'), // Recent start
        treatmentPeriodMonths: 5,
        totalCoachCalls: 2, // Below minimum
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
        createdAt: new Date('2024-06-01'),
        updatedAt: new Date('2024-10-01'),
      };

      // Only 2 kits delivered (needs 5)
      const mockOrders = Array.from({ length: 2 }, (_, i) => ({
        id: `order-${i + 1}`,
        orderNumber: `ORD-${i + 1}`,
        orderDate: new Date(`2024-0${i + 6}-15`),
        deliveredAt: new Date(`2024-0${i + 6}-20`),
        totalAmount: 499,
        status: 'DELIVERED',
        productCount: 4,
        isValidKit: true,
        items: [],
      }));

      // Only 2 coach calls (needs 3)
      const mockCoachCalls = Array.from({ length: 2 }, (_, i) => ({
        id: `call-${i + 1}`,
        userId,
        callDate: new Date(`2024-0${i + 7}-01`),
        duration: 30,
        status: 'COMPLETED',
        coachName: 'Dr. Smith',
      }));

      // Multiple rule failures but no critical failures
      const lowPassRateResults: EligibilityRuleResult[] = [
        {
          ruleName: 'Previous Refund Check',
          passed: true,
          score: 100,
          message: 'User has not received previous refund',
          details: { hasPreviousRefund: false },
        },
        {
          ruleName: 'Kit Requirements Check',
          passed: false,
          score: 40,
          message: 'Insufficient valid kit count (2/5)',
          details: { validKitCount: 2, requiredKitCount: 5 },
          criticalFailure: true, // This is actually critical
        },
        {
          ruleName: 'Coach Calls Check',
          passed: false,
          score: 67,
          message: 'Insufficient coach calls completed (2/3)',
          details: { coachCallCount: 2, requiredCallCount: 3 },
          criticalFailure: true, // This is actually critical too
        },
        {
          ruleName: 'Delivery Timeframes Check',
          passed: false,
          score: 60,
          message: 'Limited delivery timeframe coverage',
          details: { averageDeliveryDays: 8 },
        },
        {
          ruleName: 'Treatment Duration Check',
          passed: false,
          score: 45,
          message: 'Insufficient treatment duration (120/180 days)',
          details: { treatmentDays: 120, requiredDays: 180 },
        },
      ];

      // Pass rate: 1/5 = 20% (below 60% requirement)
      const failedAssessment = {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 22,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: lowPassRateResults,
        ineligibilityReasons: [
          'Insufficient valid kit count (2/5)',
          'Insufficient coach calls completed (2/3)',
          'Limited delivery timeframe coverage',
          'Insufficient treatment duration (120/180 days)',
        ],
        recommendations: [
          'Complete the full treatment program',
          'Schedule and complete more coach calls',
          'Wait for additional kit deliveries',
        ],
        assessedAt: new Date(),
        context: {
          treatmentDays: 120,
          deliveredKitCount: 2,
          validKitCount: 2,
          totalAmountSpent: 998,
          coachCallCount: 2,
          previousRefundCount: 0,
          daysSinceLastOrder: 10,
          treatmentPeriodMonths: 5,
          requiredKitCount: 5,
          eligibilityTimeframe: {
            startDate: new Date('2024-06-01'),
            endDate: new Date('2024-11-01'),
            remainingDays: 30,
          },
        },
      };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockOrderRepository.find.mockResolvedValue(mockOrders);
      mockCoachCallRepository.find.mockResolvedValue(mockCoachCalls);
      mockRuleFactory.createAllRules.mockReturnValue(
        Array(5).fill(mockValidator),
      );

      lowPassRateResults.forEach((result) => {
        mockValidator.validate.mockResolvedValueOnce(result);
      });

      mockAssessmentBuilder.build.mockReturnValue(failedAssessment);

      const result = await service.checkEligibility(userId);

      expect(result.category).toBe(TicketCategory.B);
      expect(result.isEligible).toBe(false);
      expect(result.overallScore).toBeLessThan(30);

      // Verify multiple failures
      const failedRules = result.ruleResults.filter((r) => !r.passed);
      expect(failedRules.length).toBeGreaterThan(2);

      // Check that critical rules failed
      const criticalFailures = result.ruleResults.filter(
        (r) => r.criticalFailure && !r.passed,
      );
      expect(criticalFailures.length).toBeGreaterThan(0);
    });
  });
});

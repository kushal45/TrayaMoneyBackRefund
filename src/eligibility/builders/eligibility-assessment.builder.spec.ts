import { Test, TestingModule } from '@nestjs/testing';
import { EligibilityAssessmentBuilder } from './eligibility-assessment.builder';
import { TicketCategory } from '../../common/enums';
import {
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityLevel,
} from '../interfaces/eligibility.interfaces';

describe('EligibilityAssessmentBuilder', () => {
  let builder: EligibilityAssessmentBuilder;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [EligibilityAssessmentBuilder],
    }).compile();

    builder = module.get<EligibilityAssessmentBuilder>(
      EligibilityAssessmentBuilder,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Builder Pattern Fundamentals', () => {
    it('should be injectable and properly initialized', () => {
      expect(builder).toBeDefined();
      expect(builder).toBeInstanceOf(EligibilityAssessmentBuilder);
    });

    it('should provide fluent interface for method chaining', () => {
      const result = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A);

      expect(result).toBe(builder);
      expect(result).toBeInstanceOf(EligibilityAssessmentBuilder);
    });

    it('should reset builder state properly', () => {
      // Build initial assessment
      builder
        .reset()
        .setUserId('test-user-1')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .setOverallScore(85);

      const firstAssessment = builder.build();

      // Reset and build different assessment
      const secondAssessment = builder
        .reset()
        .setUserId('test-user-2')
        .setEligible(false)
        .setCategory(TicketCategory.B)
        .setOverallScore(45)
        .build();

      expect(firstAssessment.userId).toBe('test-user-1');
      expect(firstAssessment.isEligible).toBe(true);
      expect(firstAssessment.overallScore).toBe(85);

      expect(secondAssessment.userId).toBe('test-user-2');
      expect(secondAssessment.isEligible).toBe(false);
      expect(secondAssessment.overallScore).toBe(45);
    });
  });

  describe('Basic Property Setting', () => {
    it('should set user ID correctly', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user-123')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      expect(assessment.userId).toBe('test-user-123');
    });

    it('should set eligibility status correctly', () => {
      const eligibleAssessment = builder
        .reset()
        .setUserId('user-1')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      const ineligibleAssessment = builder
        .reset()
        .setUserId('user-2')
        .setEligible(false)
        .setCategory(TicketCategory.B)
        .build();

      expect(eligibleAssessment.isEligible).toBe(true);
      expect(ineligibleAssessment.isEligible).toBe(false);
    });

    it('should set category correctly', () => {
      const categoryAAssessment = builder
        .reset()
        .setUserId('user-1')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      const categoryBAssessment = builder
        .reset()
        .setUserId('user-2')
        .setEligible(false)
        .setCategory(TicketCategory.B)
        .build();

      expect(categoryAAssessment.category).toBe(TicketCategory.A);
      expect(categoryBAssessment.category).toBe(TicketCategory.B);
    });

    it('should set overall score correctly', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .setOverallScore(87.5)
        .build();

      expect(assessment.overallScore).toBe(87.5);
    });

    it('should set eligibility level correctly', () => {
      const highLevelAssessment = builder
        .reset()
        .setUserId('user-1')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .setEligibilityLevel(EligibilityLevel.FULLY_ELIGIBLE)
        .build();

      const lowLevelAssessment = builder
        .reset()
        .setUserId('user-2')
        .setEligible(false)
        .setCategory(TicketCategory.B)
        .setEligibilityLevel(EligibilityLevel.INELIGIBLE)
        .build();

      expect(highLevelAssessment.eligibilityLevel).toBe(EligibilityLevel.FULLY_ELIGIBLE);
      expect(lowLevelAssessment.eligibilityLevel).toBe(EligibilityLevel.INELIGIBLE);
    });
  });

  describe('Context Management', () => {
    const mockContext: EligibilityContext = {
      userId: 'test-user',
      user: {
        id: 'test-user',
        name: 'Test User',
        email: 'test@example.com',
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
      coachCalls: [],
    };

    it('should set context and derive summary correctly', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setContext(mockContext)
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      expect(assessment.context).toBeDefined();
      expect(assessment.context.userId).toBe('test-user');
      expect(assessment.context.treatmentPeriodMonths).toBe(5);
      expect(assessment.context.totalCoachCalls).toBe(5);
      expect(assessment.context.hasPreviousRefund).toBe(false);
      expect(assessment.context.totalRefundReceived).toBe(0);
      expect(assessment.context.isActive).toBe(true);
    });

    it('should calculate treatment days correctly', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setContext(mockContext)
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      // From 2024-01-01 to 2024-06-01 = ~151 days
      expect(assessment.context.treatmentDays).toBeGreaterThan(150);
      expect(assessment.context.treatmentDays).toBeLessThan(155);
    });
  });

  describe('Rule Results Management', () => {
    const mockRuleResult: EligibilityRuleResult = {
      ruleName: 'Previous Refund Check',
      passed: true,
      score: 25,
      weight: 25,
      message: 'User has not received previous refund',
      details: {
        hasPreviousRefund: false,
        ticketsFound: 0,
        rejectionWindow: 45,
      },
    };

    it('should add single rule result correctly', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .addRuleResult(mockRuleResult)
        .build();

      expect(assessment.ruleResults).toHaveLength(1);
      expect(assessment.ruleResults[0]).toEqual(mockRuleResult);
    });

    it('should add multiple rule results correctly', () => {
      const kitResult: EligibilityRuleResult = {
        ruleName: 'Kit Requirements Check',
        passed: true,
        score: 20,
        weight: 20,
        message: 'Kit requirements satisfied',
        details: { requiredKits: 5, receivedKits: 5 },
      };

      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .addRuleResult(mockRuleResult)
        .addRuleResult(kitResult)
        .build();

      expect(assessment.ruleResults).toHaveLength(2);
      expect(assessment.ruleResults[0].ruleName).toBe('Previous Refund Check');
      expect(assessment.ruleResults[1].ruleName).toBe('Kit Requirements Check');
    });
  });

  describe('Build Process Validation', () => {
    it('should throw error when building without required user ID', () => {
      expect(() => {
        builder.reset().setEligible(true).setCategory(TicketCategory.A).build();
      }).toThrow('User ID is required to build assessment');
    });

    it('should successfully build with minimal required fields', () => {
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      expect(assessment).toBeDefined();
      expect(assessment.userId).toBe('test-user');
      expect(assessment.isEligible).toBe(true);
      expect(assessment.category).toBe(TicketCategory.A);
      expect(assessment.assessedAt).toBeInstanceOf(Date);
      expect(assessment.ruleResults).toBeDefined();
      expect(assessment.ineligibilityReasons).toBeDefined();
      expect(assessment.recommendations).toBeDefined();
      expect(assessment.context).toBeDefined();
    });

    it('should ensure assessedAt is always set', () => {
      const beforeBuild = new Date();
      
      const assessment = builder
        .reset()
        .setUserId('test-user')
        .setEligible(true)
        .setCategory(TicketCategory.A)
        .build();

      const afterBuild = new Date();

      expect(assessment.assessedAt).toBeInstanceOf(Date);
      expect(assessment.assessedAt.getTime()).toBeGreaterThanOrEqual(beforeBuild.getTime());
      expect(assessment.assessedAt.getTime()).toBeLessThanOrEqual(afterBuild.getTime());
    });
  });

  describe('Builder Performance', () => {
    it('should efficiently build assessments', () => {
      const startTime = Date.now();

      // Build multiple assessments
      for (let i = 0; i < 100; i++) {
        builder
          .reset()
          .setUserId(`user-${i}`)
          .setEligible(i % 2 === 0)
          .setCategory(i % 2 === 0 ? TicketCategory.A : TicketCategory.B)
          .setOverallScore(Math.random() * 100)
          .build();
      }

      const endTime = Date.now();
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });
});
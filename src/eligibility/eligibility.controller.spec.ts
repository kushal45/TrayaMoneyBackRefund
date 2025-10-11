import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { EligibilityController } from './eligibility.controller';
import { EligibilityService } from './eligibility.service';
import { TicketCategory } from '../common/enums';
import {
  EligibilityRuleType,
  EligibilityLevel,
} from './interfaces/eligibility.interfaces';

describe('EligibilityController (Integration)', () => {
  let app: INestApplication;
  let eligibilityService: EligibilityService;

  const mockEligibilityService = {
    checkEligibility: jest.fn(),
    validateSpecificRule: jest.fn(),
    bulkCheckEligibility: jest.fn(),
    getUserCategory: jest.fn(),
    getIneligibilityReasons: jest.fn(),
    getAvailableRules: jest.fn(),
    getEligibilityStats: jest.fn(),
    healthCheck: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [EligibilityController],
      providers: [
        {
          provide: EligibilityService,
          useValue: mockEligibilityService,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));

    await app.init();

    eligibilityService = module.get<EligibilityService>(EligibilityService);

    // Reset all mocks before each test
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /eligibility/check/:userId', () => {
    const mockAssessment = {
      userId: '123e4567-e89b-12d3-a456-426614174000',
      isEligible: true,
      category: TicketCategory.A,
      overallScore: 85.5,
      eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
      ruleResults: [
        {
          ruleName: 'Previous Refund Check',
          passed: true,
          score: 25,
          weight: 25,
          message: 'No previous refund found',
          details: { hasPreviousRefund: false },
        },
        {
          ruleName: 'Kit Requirements Check',
          passed: true,
          score: 20,
          weight: 20,
          message: 'Kit requirements satisfied',
          details: { requiredKits: 5, receivedKits: 5 },
        },
      ],
      ineligibilityReasons: [],
      recommendations: ['Continue with current treatment plan'],
      assessedAt: new Date('2024-10-11T10:00:00Z'),
      context: {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        treatmentPeriodMonths: 5,
        treatmentDays: 150,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        totalRefundReceived: 0,
        isActive: true,
        orderCount: 5,
        ticketCount: 0,
      },
    };

    it('should return eligibility assessment for valid user ID', async () => {
      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '123e4567-e89b-12d3-a456-426614174000',
          isEligible: true,
          category: TicketCategory.A,
          overallScore: 85.5,
          eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
          ruleResults: expect.arrayContaining([
            expect.objectContaining({
              ruleName: 'Previous Refund Check',
              passed: true,
              score: 25,
            }),
          ]),
          ineligibilityReasons: [],
          recommendations: expect.arrayContaining([
            'Continue with current treatment plan',
          ]),
        },
      });

      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        true,
        true,
      );
    });

    it('should return eligibility assessment with includeDetails=false', async () => {
      const simpleAssessment = {
        ...mockAssessment,
        ruleResults: [],
        context: undefined,
      };
      mockEligibilityService.checkEligibility.mockResolvedValue(
        simpleAssessment,
      );

      const response = await request(app.getHttpServer())
        .get(
          '/eligibility/check/123e4567-e89b-12d3-a456-426614174000?includeDetails=false',
        )
        .expect(200);

      expect(response.body.data.ruleResults).toEqual([]);
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        false,
        true,
      );
    });

    it('should return eligibility assessment with includeRecommendations=false', async () => {
      const noRecommendationsAssessment = {
        ...mockAssessment,
        recommendations: [],
      };
      mockEligibilityService.checkEligibility.mockResolvedValue(
        noRecommendationsAssessment,
      );

      const response = await request(app.getHttpServer())
        .get(
          '/eligibility/check/123e4567-e89b-12d3-a456-426614174000?includeRecommendations=false',
        )
        .expect(200);

      expect(response.body.data.recommendations).toEqual([]);
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        true,
        false,
      );
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/check/invalid-uuid')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.stringContaining('Validation failed'),
        }),
      });
    });

    it('should return ineligible assessment for ineligible user', async () => {
      const ineligibleAssessment = {
        userId: '123e4567-e89b-12d3-a456-426614174001',
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 35.0,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: [
          {
            ruleName: 'Previous Refund Check',
            passed: false,
            score: 0,
            weight: 25,
            message: 'Previous refund found within 45 days',
            details: { hasPreviousRefund: true, daysSinceRefund: 30 },
          },
        ],
        ineligibilityReasons: ['Previous refund received within 45 days'],
        recommendations: ['Wait 15 more days before reapplying'],
        assessedAt: new Date('2024-10-11T10:00:00Z'),
        context: {
          userId: '123e4567-e89b-12d3-a456-426614174001',
          treatmentPeriodMonths: 5,
          treatmentDays: 150,
          totalCoachCalls: 3,
          hasPreviousRefund: true,
          totalRefundReceived: 500.0,
          isActive: false,
          orderCount: 4,
          ticketCount: 1,
        },
      };

      mockEligibilityService.checkEligibility.mockResolvedValue(
        ineligibleAssessment,
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174001')
        .expect(200);

      expect(response.body.data).toMatchObject({
        isEligible: false,
        category: TicketCategory.B,
        ineligibilityReasons: ['Previous refund received within 45 days'],
        recommendations: ['Wait 15 more days before reapplying'],
      });
    });

    it('should handle service errors gracefully', async () => {
      mockEligibilityService.checkEligibility.mockRejectedValue(
        new Error('Service unavailable'),
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174000')
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.stringContaining('Service unavailable'),
        }),
      });
    });
  });

  describe('POST /eligibility/validate-rule', () => {
    const mockRuleResult = {
      ruleName: 'Previous Refund Check',
      passed: true,
      score: 25,
      weight: 25,
      message: 'No previous refund found',
      details: { hasPreviousRefund: false },
    };

    it('should validate specific rule successfully', async () => {
      mockEligibilityService.validateSpecificRule.mockResolvedValue(
        mockRuleResult,
      );

      const requestBody = {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        ruleType: EligibilityRuleType.PREVIOUS_REFUND,
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send(requestBody)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          ruleName: 'Previous Refund Check',
          passed: true,
          score: 25,
          weight: 25,
        },
      });

      expect(mockEligibilityService.validateSpecificRule).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        EligibilityRuleType.PREVIOUS_REFUND,
      );
    });

    it('should return validation error for invalid request body', async () => {
      const invalidBody = {
        userId: 'invalid-uuid',
        ruleType: 'INVALID_RULE',
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send(invalidBody)
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.arrayContaining([
            expect.stringContaining('userId must be a UUID'),
          ]),
        }),
      });
    });

    it('should validate failing rule correctly', async () => {
      const failingRuleResult = {
        ruleName: 'Kit Requirements Check',
        passed: false,
        score: 0,
        weight: 20,
        message: 'Insufficient kits received',
        details: { requiredKits: 5, receivedKits: 3 },
      };

      mockEligibilityService.validateSpecificRule.mockResolvedValue(
        failingRuleResult,
      );

      const requestBody = {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        ruleType: EligibilityRuleType.KIT_REQUIREMENTS,
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send(requestBody)
        .expect(200);

      expect(response.body.data).toMatchObject({
        passed: false,
        score: 0,
        message: 'Insufficient kits received',
      });
    });
  });

  describe('POST /eligibility/bulk-check', () => {
    const mockBulkResult = {
      totalProcessed: 3,
      eligibleUsers: 2,
      ineligibleUsers: 1,
      results: [
        {
          userId: '123e4567-e89b-12d3-a456-426614174000',
          isEligible: true,
          category: TicketCategory.A,
          overallScore: 85.5,
          assessedAt: new Date('2024-10-11T10:00:00Z'),
        },
        {
          userId: '123e4567-e89b-12d3-a456-426614174001',
          isEligible: true,
          category: TicketCategory.A,
          overallScore: 75.0,
          assessedAt: new Date('2024-10-11T10:00:00Z'),
        },
        {
          userId: '123e4567-e89b-12d3-a456-426614174002',
          isEligible: false,
          category: TicketCategory.B,
          overallScore: 35.0,
          assessedAt: new Date('2024-10-11T10:00:00Z'),
        },
      ],
    };

    it('should process bulk eligibility check successfully', async () => {
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue(
        mockBulkResult,
      );

      const requestBody = {
        userIds: [
          '123e4567-e89b-12d3-a456-426614174000',
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174002',
        ],
        includeDetails: false,
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send(requestBody)
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          totalProcessed: 3,
          eligibleUsers: 2,
          ineligibleUsers: 1,
          results: expect.arrayContaining([
            expect.objectContaining({
              userId: '123e4567-e89b-12d3-a456-426614174000',
              isEligible: true,
            }),
            expect.objectContaining({
              userId: '123e4567-e89b-12d3-a456-426614174002',
              isEligible: false,
            }),
          ]),
        },
      });

      expect(mockEligibilityService.bulkCheckEligibility).toHaveBeenCalledWith(
        [
          '123e4567-e89b-12d3-a456-426614174000',
          '123e4567-e89b-12d3-a456-426614174001',
          '123e4567-e89b-12d3-a456-426614174002',
        ],
        false,
      );
    });

    it('should validate request body for bulk check', async () => {
      const invalidBody = {
        userIds: ['invalid-uuid'],
        includeDetails: 'not-boolean',
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send(invalidBody)
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.arrayContaining([
            expect.stringContaining('each value in userIds must be a UUID'),
          ]),
        }),
      });
    });

    it('should handle empty user IDs array', async () => {
      const emptyResult = {
        totalProcessed: 0,
        eligibleUsers: 0,
        ineligibleUsers: 0,
        results: [],
      };

      mockEligibilityService.bulkCheckEligibility.mockResolvedValue(
        emptyResult,
      );

      const requestBody = {
        userIds: [],
        includeDetails: false,
      };

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send(requestBody)
        .expect(200);

      expect(response.body.data).toMatchObject({
        totalProcessed: 0,
        eligibleUsers: 0,
        ineligibleUsers: 0,
        results: [],
      });
    });
  });

  describe('GET /eligibility/category/:userId', () => {
    it('should return user category successfully', async () => {
      const mockCategory = {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        category: TicketCategory.A,
        isEligible: true,
        assignedAt: new Date('2024-10-11T10:00:00Z'),
        reasoning: 'User meets all eligibility criteria',
      };

      mockEligibilityService.getUserCategory.mockResolvedValue(mockCategory);

      const response = await request(app.getHttpServer())
        .get('/eligibility/category/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '123e4567-e89b-12d3-a456-426614174000',
          category: TicketCategory.A,
          isEligible: true,
          reasoning: 'User meets all eligibility criteria',
        },
      });

      expect(mockEligibilityService.getUserCategory).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
      );
    });

    it('should return Category B for ineligible user', async () => {
      const mockCategory = {
        userId: '123e4567-e89b-12d3-a456-426614174001',
        category: TicketCategory.B,
        isEligible: false,
        assignedAt: new Date('2024-10-11T10:00:00Z'),
        reasoning: 'User has received previous refund within 45 days',
      };

      mockEligibilityService.getUserCategory.mockResolvedValue(mockCategory);

      const response = await request(app.getHttpServer())
        .get('/eligibility/category/123e4567-e89b-12d3-a456-426614174001')
        .expect(200);

      expect(response.body.data).toMatchObject({
        category: TicketCategory.B,
        isEligible: false,
        reasoning: 'User has received previous refund within 45 days',
      });
    });

    it('should validate UUID parameter', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/category/invalid-uuid')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.stringContaining('Validation failed'),
        }),
      });
    });
  });

  describe('GET /eligibility/reasons/:userId', () => {
    it('should return ineligibility reasons for ineligible user', async () => {
      const mockReasons = {
        userId: '123e4567-e89b-12d3-a456-426614174001',
        isEligible: false,
        reasons: [
          'Previous refund received within 45 days',
          'Insufficient kit requirements (3/5)',
          'Less than minimum coach calls (2/3)',
        ],
        detailedReasons: [
          {
            ruleType: EligibilityRuleType.PREVIOUS_REFUND,
            ruleName: 'Previous Refund Check',
            reason: 'Previous refund received within 45 days',
            details: { daysSinceRefund: 30, minimumDays: 45 },
          },
          {
            ruleType: EligibilityRuleType.KIT_REQUIREMENTS,
            ruleName: 'Kit Requirements Check',
            reason: 'Insufficient kit requirements (3/5)',
            details: { requiredKits: 5, receivedKits: 3 },
          },
        ],
        assessedAt: new Date('2024-10-11T10:00:00Z'),
      };

      mockEligibilityService.getIneligibilityReasons.mockResolvedValue(
        mockReasons,
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/reasons/123e4567-e89b-12d3-a456-426614174001')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '123e4567-e89b-12d3-a456-426614174001',
          isEligible: false,
          reasons: expect.arrayContaining([
            'Previous refund received within 45 days',
            'Insufficient kit requirements (3/5)',
          ]),
          detailedReasons: expect.arrayContaining([
            expect.objectContaining({
              ruleType: EligibilityRuleType.PREVIOUS_REFUND,
              reason: 'Previous refund received within 45 days',
            }),
          ]),
        },
      });
    });

    it('should return empty reasons for eligible user', async () => {
      const mockReasons = {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        isEligible: true,
        reasons: [],
        detailedReasons: [],
        assessedAt: new Date('2024-10-11T10:00:00Z'),
      };

      mockEligibilityService.getIneligibilityReasons.mockResolvedValue(
        mockReasons,
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/reasons/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      expect(response.body.data).toMatchObject({
        isEligible: true,
        reasons: [],
        detailedReasons: [],
      });
    });
  });

  describe('GET /eligibility/rules', () => {
    it('should return available eligibility rules', async () => {
      const mockRules = [
        {
          ruleType: EligibilityRuleType.PREVIOUS_REFUND,
          name: 'Previous Refund Check',
          description:
            'Validates user has not received previous refund within 45 days',
          weight: 25,
          isCritical: true,
          parameters: { rejectWindow: 45 },
        },
        {
          ruleType: EligibilityRuleType.KIT_REQUIREMENTS,
          name: 'Kit Requirements Check',
          description:
            'Validates kit delivery requirements based on treatment period',
          weight: 20,
          isCritical: true,
          parameters: {
            5: { required: 5, timeframe: 6 },
            8: { required: 8, timeframe: 9 },
            12: { required: 12, timeframe: 13 },
          },
        },
      ];

      mockEligibilityService.getAvailableRules.mockResolvedValue(mockRules);

      const response = await request(app.getHttpServer())
        .get('/eligibility/rules')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.arrayContaining([
          expect.objectContaining({
            ruleType: EligibilityRuleType.PREVIOUS_REFUND,
            name: 'Previous Refund Check',
            weight: 25,
            isCritical: true,
          }),
          expect.objectContaining({
            ruleType: EligibilityRuleType.KIT_REQUIREMENTS,
            name: 'Kit Requirements Check',
            weight: 20,
            isCritical: true,
          }),
        ]),
      });

      expect(mockEligibilityService.getAvailableRules).toHaveBeenCalled();
    });

    it('should filter rules by criticality', async () => {
      const criticalRules = [
        {
          ruleType: EligibilityRuleType.PREVIOUS_REFUND,
          name: 'Previous Refund Check',
          description: 'Critical rule for previous refund validation',
          weight: 25,
          isCritical: true,
          parameters: {},
        },
      ];

      mockEligibilityService.getAvailableRules.mockResolvedValue(criticalRules);

      const response = await request(app.getHttpServer())
        .get('/eligibility/rules?critical=true')
        .expect(200);

      expect(response.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            isCritical: true,
          }),
        ]),
      );

      expect(mockEligibilityService.getAvailableRules).toHaveBeenCalledWith(
        true,
      );
    });
  });

  describe('GET /eligibility/stats', () => {
    it('should return eligibility statistics', async () => {
      const mockStats = {
        totalUsers: 1000,
        eligibleUsers: 750,
        ineligibleUsers: 250,
        eligibilityRate: 75.0,
        categoryBreakdown: {
          [TicketCategory.A]: 750,
          [TicketCategory.B]: 250,
        },
        ruleFailureStats: {
          [EligibilityRuleType.PREVIOUS_REFUND]: 150,
          [EligibilityRuleType.KIT_REQUIREMENTS]: 80,
          [EligibilityRuleType.COACH_CALLS]: 60,
        },
        averageScore: 72.5,
        lastUpdated: new Date('2024-10-11T10:00:00Z'),
      };

      mockEligibilityService.getEligibilityStats.mockResolvedValue(mockStats);

      const response = await request(app.getHttpServer())
        .get('/eligibility/stats')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          totalUsers: 1000,
          eligibleUsers: 750,
          ineligibleUsers: 250,
          eligibilityRate: 75.0,
          categoryBreakdown: {
            [TicketCategory.A]: 750,
            [TicketCategory.B]: 250,
          },
          ruleFailureStats: expect.objectContaining({
            [EligibilityRuleType.PREVIOUS_REFUND]: 150,
          }),
          averageScore: 72.5,
        },
      });

      expect(mockEligibilityService.getEligibilityStats).toHaveBeenCalled();
    });

    it('should return stats with date range filter', async () => {
      const mockStats = {
        totalUsers: 100,
        eligibleUsers: 80,
        ineligibleUsers: 20,
        eligibilityRate: 80.0,
        categoryBreakdown: {
          [TicketCategory.A]: 80,
          [TicketCategory.B]: 20,
        },
        ruleFailureStats: {},
        averageScore: 78.5,
        lastUpdated: new Date('2024-10-11T10:00:00Z'),
      };

      mockEligibilityService.getEligibilityStats.mockResolvedValue(mockStats);

      const response = await request(app.getHttpServer())
        .get('/eligibility/stats?startDate=2024-10-01&endDate=2024-10-31')
        .expect(200);

      expect(response.body.data.eligibilityRate).toBe(80.0);
      expect(mockEligibilityService.getEligibilityStats).toHaveBeenCalledWith(
        new Date('2024-10-01'),
        new Date('2024-10-31'),
      );
    });
  });

  describe('GET /eligibility/health', () => {
    it('should return healthy status', async () => {
      const mockHealth = {
        status: 'healthy',
        timestamp: new Date('2024-10-11T10:00:00Z'),
        version: '1.0.0',
        dependencies: {
          database: 'connected',
          redis: 'connected',
        },
        systemMetrics: {
          memoryUsage: 85.5,
          cpuUsage: 25.3,
          uptime: 86400,
        },
      };

      mockEligibilityService.healthCheck.mockResolvedValue(mockHealth);

      const response = await request(app.getHttpServer())
        .get('/eligibility/health')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          status: 'healthy',
          dependencies: {
            database: 'connected',
            redis: 'connected',
          },
          systemMetrics: expect.objectContaining({
            memoryUsage: expect.any(Number),
            cpuUsage: expect.any(Number),
          }),
        },
      });

      expect(mockEligibilityService.healthCheck).toHaveBeenCalled();
    });

    it('should return unhealthy status when service is down', async () => {
      const mockHealth = {
        status: 'unhealthy',
        timestamp: new Date('2024-10-11T10:00:00Z'),
        version: '1.0.0',
        dependencies: {
          database: 'disconnected',
          redis: 'connected',
        },
        systemMetrics: {
          memoryUsage: 95.0,
          cpuUsage: 85.0,
          uptime: 3600,
        },
        errors: ['Database connection failed'],
      };

      mockEligibilityService.healthCheck.mockResolvedValue(mockHealth);

      const response = await request(app.getHttpServer())
        .get('/eligibility/health')
        .expect(503);

      expect(response.body.data).toMatchObject({
        status: 'unhealthy',
        dependencies: {
          database: 'disconnected',
        },
        errors: ['Database connection failed'],
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle internal server errors consistently', async () => {
      mockEligibilityService.checkEligibility.mockRejectedValue(
        new Error('Internal service error'),
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174000')
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          message: 'Internal service error',
          timestamp: expect.any(String),
        },
      });
    });

    it('should handle validation pipe errors for malformed requests', async () => {
      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send({ invalidField: 'invalid' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.any(Array),
        }),
      });
    });

    it('should handle timeout errors gracefully', async () => {
      mockEligibilityService.bulkCheckEligibility.mockRejectedValue(
        new Error('Request timeout'),
      );

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send({
          userIds: ['123e4567-e89b-12d3-a456-426614174000'],
          includeDetails: false,
        })
        .expect(500);

      expect(response.body.error.message).toContain('Request timeout');
    });
  });

  describe('Response Format Consistency', () => {
    it('should return consistent response format for all endpoints', async () => {
      // Test multiple endpoints for consistent response structure
      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.getAvailableRules.mockResolvedValue([]);

      const checkResponse = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174000')
        .expect(200);

      const rulesResponse = await request(app.getHttpServer())
        .get('/eligibility/rules')
        .expect(200);

      // Both should have consistent structure
      expect(checkResponse.body).toHaveProperty('success', true);
      expect(checkResponse.body).toHaveProperty('data');
      expect(checkResponse.body).toHaveProperty('timestamp');

      expect(rulesResponse.body).toHaveProperty('success', true);
      expect(rulesResponse.body).toHaveProperty('data');
      expect(rulesResponse.body).toHaveProperty('timestamp');
    });

    it('should return consistent error format', async () => {
      mockEligibilityService.checkEligibility.mockRejectedValue(
        new Error('Test error'),
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/123e4567-e89b-12d3-a456-426614174000')
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          message: 'Test error',
          timestamp: expect.any(String),
        },
        timestamp: expect.any(String),
      });
    });
  });
});

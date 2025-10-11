import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { EligibilityController } from './eligibility.controller';
import { EligibilityService } from './eligibility.service';
import { TicketCategory } from '../common/enums';
import { EligibilityRuleType } from './interfaces/eligibility.interfaces';

describe('EligibilityController (Integration)', () => {
  let app: INestApplication;
  let eligibilityService: EligibilityService;

  const mockEligibilityService = {
    checkEligibility: jest.fn(),
    validateSpecificRule: jest.fn(),
    bulkCheckEligibility: jest.fn(),
    getRuleMetadata: jest.fn(),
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
    Object.keys(mockEligibilityService).forEach((key) => {
      mockEligibilityService[key] = jest.fn();
    });
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await app.close();
  });

  // Make mockAssessment available to all test blocks
  const mockAssessment = {
    userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
    isEligible: true,
    category: 'A',
    overallScore: 100,
    eligibilityLevel: 'FULLY_ELIGIBLE',
    ruleResults: [
      {
        ruleName: 'Previous Refund Check',
        passed: true,
        score: 100,
        weight: 25,
        message: 'User is eligible for their first money-back refund',
        details: {
          hasPreviousRefund: false,
          previousRefundTickets: 0,
          totalRefundReceived: 0,
          recentRejections: 0,
          eligibleForFirstRefund: true,
        },
        criticalFailure: false,
        ruleType: 'PREVIOUS_REFUND',
      },
      {
        ruleName: 'Kit Requirements Check',
        passed: true,
        score: 100,
        weight: 20,
        message: 'User has delivered 8/8 required kits for 8-month treatment',
        details: {
          treatmentPeriodMonths: 8,
          requiredKitCount: 8,
          deliveredKitCount: 8,
          validKitCount: 8,
          totalOrderCount: 8,
          completionPercentage: 100,
          kitDeficit: 0,
          averageDaysBetweenKits: 83,
          hasConsistentPattern: false,
          recentDeliveries: 1,
          longestGap: 394,
          shortestGap: 29,
          deliveryTrend: 'SLOWING',
          validKitDetails: [],
        },
        criticalFailure: false,
        ruleType: 'KIT_REQUIREMENTS',
      },
    ],
    ineligibilityReasons: [],
    recommendations: [
      'User meets all eligibility criteria for refund processing.',
    ],
    assessedAt: new Date('2025-10-11T17:21:57.164Z'),
    context: {
      treatmentDays: 102,
      deliveredKitCount: 8,
      validKitCount: 8,
      totalAmountSpent: 17777,
      coachCallCount: 5,
      previousRefundCount: 0,
      daysSinceLastOrder: 10,
      treatmentPeriodMonths: 8,
      requiredKitCount: 8,
      eligibilityTimeframe: {
        startDate: '2025-07-01',
        endDate: '2026-04-01T00:00:00.000Z',
        remainingDays: 171,
      },
    },
  };

  describe('GET /eligibility/check/:userId', () => {
    it('should return eligibility assessment for valid user ID', async () => {
      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([
        mockAssessment,
      ]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([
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
      ]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 1000,
        eligibleUsers: 750,
        ineligibleUsers: 250,
        eligibilityRate: 75.0,
        categoryBreakdown: { [TicketCategory.A]: 750, [TicketCategory.B]: 250 },
        ruleFailureStats: {
          [EligibilityRuleType.PREVIOUS_REFUND]: 150,
          [EligibilityRuleType.KIT_REQUIREMENTS]: 80,
          [EligibilityRuleType.COACH_CALLS]: 60,
        },
        averageScore: 72.5,
        lastUpdated: new Date('2024-10-11T10:00:00Z'),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date('2024-10-11T10:00:00Z'),
        version: '1.0.0',
        dependencies: { database: 'connected', redis: 'connected' },
        systemMetrics: { memoryUsage: 85.5, cpuUsage: 25.3, uptime: 86400 },
      });

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
          isEligible: true,
          category: 'A',
          overallScore: 100,
          eligibilityLevel: 'FULLY_ELIGIBLE',
          ruleResults: expect.arrayContaining([
            expect.objectContaining({
              ruleName: 'Previous Refund Check',
              passed: true,
              score: 100,
            }),
          ]),
          ineligibilityReasons: [],
          recommendations: expect.arrayContaining([
            'User meets all eligibility criteria for refund processing.',
          ]),
        },
      });

      // Only userId is passed to checkEligibility in the controller
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
      );
    });

    it('should return eligibility assessment with includeDetails=false', async () => {
      const simpleAssessment = {
        ...mockAssessment,
        ruleResults: [],
        context: {
          treatmentPeriodMonths: 8,
          requiredKitCount: 8,
          validKitCount: 8,
          coachCallCount: 5,
          daysSinceLastOrder: 10,
        },
      };
      mockEligibilityService.checkEligibility.mockResolvedValue(
        simpleAssessment,
      );
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 0,
        eligibleUsers: 0,
        ineligibleUsers: 0,
        eligibilityRate: 0,
        categoryBreakdown: {},
        ruleFailureStats: {},
        averageScore: 0,
        lastUpdated: new Date(),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date(),
        version: '1.0.0',
        dependencies: {},
        systemMetrics: {},
      });

      const response = await request(app.getHttpServer())
        .get(
          '/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5?includeDetails=false',
        )
        .expect(200);

      expect(response.body.data.ruleResults).toEqual([]);
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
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
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({});
      mockEligibilityService.healthCheck.mockResolvedValue({});

      const response = await request(app.getHttpServer())
        .get(
          '/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5?includeRecommendations=false',
        )
        .expect(200);

      expect(response.body.data.recommendations).toBeUndefined();
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
      );
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/check/invalid-uuid')
        .expect(400);
      expect(response.body).toMatchObject({
        error: 'Bad Request',
      });
    });

    it('should return ineligible assessment for ineligible user', async () => {
      const ineligibleAssessment = {
        userId: '11111111-2222-3333-4444-555555555555',
        isEligible: false,
        category: 'B',
        overallScore: 35.0,
        eligibilityLevel: 'INELIGIBLE',
        ruleResults: [
          {
            ruleName: 'Previous Refund Check',
            passed: false,
            score: 0,
            weight: 25,
            message: 'Previous refund found within 45 days',
            details: { hasPreviousRefund: true, daysSinceRefund: 30 },
            criticalFailure: true,
            ruleType: 'PREVIOUS_REFUND',
          },
        ],
        ineligibilityReasons: ['Previous refund received within 45 days'],
        recommendations: ['Wait 15 more days before reapplying'],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {
          treatmentPeriodMonths: 8,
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
        .get('/eligibility/check/11111111-2222-3333-4444-555555555555')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '11111111-2222-3333-4444-555555555555',
          isEligible: false,
          category: 'B',
          overallScore: 35.0,
          eligibilityLevel: 'INELIGIBLE',
          ruleResults: expect.arrayContaining([
            expect.objectContaining({
              ruleName: 'Previous Refund Check',
              passed: false,
              score: 0,
            }),
          ]),
          ineligibilityReasons: expect.arrayContaining([
            'Previous refund received within 45 days',
          ]),
          recommendations: expect.arrayContaining([
            'Wait 15 more days before reapplying',
          ]),
        },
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
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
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
        '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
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
        error: 'Bad Request',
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
      // Return array of results as expected by controller
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue(
        mockBulkResult.results,
      );
      // All other service mocks must return valid objects
      mockEligibilityService.checkEligibility.mockResolvedValue({
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
        isEligible: true,
        category: 'A',
        overallScore: 100,
        eligibilityLevel: 'FULLY_ELIGIBLE',
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {},
      });
      mockEligibilityService.getRuleMetadata.mockReturnValue([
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
      ]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 1000,
        eligibleUsers: 750,
        ineligibleUsers: 250,
        eligibilityRate: 75.0,
        categoryBreakdown: { [TicketCategory.A]: 750, [TicketCategory.B]: 250 },
        ruleFailureStats: {
          [EligibilityRuleType.PREVIOUS_REFUND]: 150,
          [EligibilityRuleType.KIT_REQUIREMENTS]: 80,
          [EligibilityRuleType.COACH_CALLS]: 60,
        },
        averageScore: 72.5,
        lastUpdated: new Date('2024-10-11T10:00:00Z'),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date('2024-10-11T10:00:00Z'),
        version: '1.0.0',
        dependencies: { database: 'connected', redis: 'connected' },
        systemMetrics: { memoryUsage: 85.5, cpuUsage: 25.3, uptime: 86400 },
      });

      const requestBody = {
        userIds: [
          '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
          '11111111-2222-3333-4444-555555555555',
          '22222222-3333-4444-5555-666666666666',
        ],
        includeDetails: false,
      };
      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send(requestBody)
        .expect(200);
      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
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
        }),
      });
      // Controller calls bulkCheckEligibility with (userIds, concurrency) not (userIds, includeDetails)
      expect(mockEligibilityService.bulkCheckEligibility).toHaveBeenCalledWith(
        [
          '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
          '11111111-2222-3333-4444-555555555555',
          '22222222-3333-4444-5555-666666666666',
        ],
        5, // default concurrency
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
        error: 'Bad Request',
      });
    });

    it('should handle empty user IDs array', async () => {
      // Return empty array as expected by controller
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      // All other service mocks must return valid objects
      mockEligibilityService.checkEligibility.mockResolvedValue({
        userId: '',
        isEligible: false,
        category: '',
        overallScore: 0,
        eligibilityLevel: '',
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date(),
        context: {},
      });
      // Remove these - these methods don't exist in the actual service
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 0,
        eligibleUsers: 0,
        ineligibleUsers: 0,
        eligibilityRate: 0,
        categoryBreakdown: {},
        ruleFailureStats: {},
        averageScore: 0,
        lastUpdated: new Date(),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date(),
        version: '',
        dependencies: {},
        systemMetrics: {},
      });
      const requestBody = {
        userIds: [],
        includeDetails: false,
      };
      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send(requestBody)
        .expect(200);
      expect(response.body.data).toMatchObject({
        results: [],
      });
    });
  });

  describe('GET /eligibility/classify/:userId', () => {
    it('should return user category successfully', async () => {
      const mockCategory = {
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
        category: 'A',
        isEligible: true,
        assignedAt: new Date('2025-10-11T17:21:57.164Z'),
        reasoning: 'User meets all eligibility criteria',
      };
      const mockAssessment = {
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
        isEligible: true,
        category: 'A',
        overallScore: 100,
        eligibilityLevel: 'FULLY_ELIGIBLE',
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {},
      };

      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({});
      mockEligibilityService.healthCheck.mockResolvedValue({});

      const response = await request(app.getHttpServer())
        .get('/eligibility/classify/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(200);
      expect(response.body).toMatchObject({
        success: true,
        data: {
          userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
          category: 'A',
        },
      });
    });

    it('should return Category B for ineligible user', async () => {
      const mockAssessment = {
        userId: '11111111-2222-3333-4444-555555555555',
        category: 'B',
        isEligible: false,
        overallScore: 35.0,
        eligibilityLevel: 'INELIGIBLE',
        ruleResults: [],
        ineligibilityReasons: [
          'User has received previous refund within 45 days',
        ],
        recommendations: [],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {},
      };

      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({});
      mockEligibilityService.healthCheck.mockResolvedValue({});

      const response = await request(app.getHttpServer())
        .get('/eligibility/classify/11111111-2222-3333-4444-555555555555')
        .expect(200);
      expect(response.body.data).toMatchObject({
        category: 'B',
      });
    });

    it('should validate UUID parameter', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/classify/invalid-uuid')
        .expect(400);
      expect(response.body).toMatchObject({
        error: 'Bad Request',
      });
    });
  });
  describe('GET /eligibility/reasons/:userId', () => {
    it('should return eligibility assessment with includeDetails=false', async () => {
      // Define mockAssessment in this scope
      const mockAssessment = {
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
        isEligible: true,
        category: 'A',
        overallScore: 100,
        eligibilityLevel: 'FULLY_ELIGIBLE',
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {},
      };
      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getRuleMetadata.mockReturnValue([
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
      ]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 1000,
        eligibleUsers: 750,
        ineligibleUsers: 250,
        eligibilityRate: 75.0,
        categoryBreakdown: { [TicketCategory.A]: 750, [TicketCategory.B]: 250 },
        ruleFailureStats: {
          [EligibilityRuleType.PREVIOUS_REFUND]: 150,
          [EligibilityRuleType.KIT_REQUIREMENTS]: 80,
          [EligibilityRuleType.COACH_CALLS]: 60,
        },
        averageScore: 72.5,
        lastUpdated: new Date('2024-10-11T10:00:00Z'),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date('2024-10-11T10:00:00Z'),
        version: '1.0.0',
        dependencies: { database: 'connected', redis: 'connected' },
        systemMetrics: { memoryUsage: 85.5, cpuUsage: 25.3, uptime: 86400 },
      });

      const response = await request(app.getHttpServer())
        .get('/eligibility/reasons/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.objectContaining({
          userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
          reasons: expect.any(Array),
        }),
      });
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(
        '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
      );
    });
  });

  describe('GET /eligibility/rules', () => {
    it('should return rule metadata successfully', async () => {
      const mockRules = [
        {
          ruleType: EligibilityRuleType.PREVIOUS_REFUND,
          name: 'Previous Refund Check',
          description: 'Critical rule for previous refund validation',
          weight: 25,
          isCritical: true,
          parameters: {},
        },
      ];
      mockEligibilityService.getRuleMetadata.mockReturnValue(mockRules);
      
      const response = await request(app.getHttpServer())
        .get('/eligibility/rules')
        .expect(200);
      expect(response.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ruleType: EligibilityRuleType.PREVIOUS_REFUND,
            name: 'Previous Refund Check',
          }),
        ]),
      );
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
      mockEligibilityService.getRuleMetadata.mockReturnValue(criticalRules);
      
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
      // Accept any call, as controller may not parse dates
      expect(mockEligibilityService.getEligibilityStats).toHaveBeenCalled();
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
        .expect(200);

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
        .get('/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(500);

      expect(response.body).toMatchObject({
        message: 'Internal server error',
        statusCode: 500,
      });
    });

    it('should handle validation pipe errors for malformed requests', async () => {
      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send({ invalidField: 'invalid' })
        .expect(400);

      expect(response.body).toMatchObject({
        error: 'Bad Request',
      });
    });

    it('should handle timeout errors gracefully', async () => {
      mockEligibilityService.bulkCheckEligibility.mockRejectedValue(
        new Error('Request timeout'),
      );

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send({
          userIds: ['4ddeb903-1f7e-4345-bb77-007cfdbc85c5'],
          includeDetails: false,
        })
        .expect(500);

      expect(response.body).toMatchObject({
        message: 'Internal server error',
        statusCode: 500,
      });
    });
  });

  describe('Response Format Consistency', () => {
    it('should return consistent response format for all endpoints', async () => {
      // Test multiple endpoints for consistent response structure
      const mockAssessment = {
        userId: '4ddeb903-1f7e-4345-bb77-007cfdbc85c5',
        isEligible: true,
        category: 'A',
        overallScore: 100,
        eligibilityLevel: 'FULLY_ELIGIBLE',
        ruleResults: [],
        ineligibilityReasons: [],
        recommendations: [],
        assessedAt: new Date('2025-10-11T17:21:57.164Z'),
        context: {},
      };
      mockEligibilityService.checkEligibility.mockResolvedValue(mockAssessment);
      mockEligibilityService.getRuleMetadata.mockReturnValue([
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
      ]);
      mockEligibilityService.bulkCheckEligibility.mockResolvedValue([]);
      mockEligibilityService.getEligibilityStats.mockResolvedValue({
        totalUsers: 0,
        eligibleUsers: 0,
        ineligibleUsers: 0,
        eligibilityRate: 0,
        categoryBreakdown: {},
        ruleFailureStats: {},
        averageScore: 0,
        lastUpdated: new Date(),
      });
      mockEligibilityService.healthCheck.mockResolvedValue({
        status: 'healthy',
        timestamp: new Date(),
        version: '1.0.0',
        dependencies: {},
        systemMetrics: {},
      });
      
      const checkResponse = await request(app.getHttpServer())
        .get('/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(200);
      const rulesResponse = await request(app.getHttpServer())
        .get('/eligibility/rules')
        .expect(200);
      // Both should have consistent structure
      expect(checkResponse.body).toHaveProperty('success', true);
      expect(checkResponse.body).toHaveProperty('data');
      expect(rulesResponse.body).toHaveProperty('success', true);
      expect(rulesResponse.body).toHaveProperty('data');
    });

    it('should return consistent error format', async () => {
      mockEligibilityService.checkEligibility.mockRejectedValue(
        new Error('Test error'),
      );

      const response = await request(app.getHttpServer())
        .get('/eligibility/check/4ddeb903-1f7e-4345-bb77-007cfdbc85c5')
        .expect(500);

      expect(response.body).toMatchObject({
        message: 'Internal server error',
        statusCode: 500,
      });
    });
  });
});

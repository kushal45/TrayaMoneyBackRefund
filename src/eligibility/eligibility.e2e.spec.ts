import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import { EligibilityModule } from './eligibility.module';
import { SeedService } from '../seed/seed.service';
import { User } from '../users/entities/user.entity';
import { Order } from '../orders/entities/order.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { CoachCall } from '../coach-calls/entities/coach-call.entity';
import { TicketCategory } from '../common/enums';
import { EligibilityLevel } from './interfaces/eligibility.interfaces';

describe('Eligibility End-to-End Tests', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let seedService: SeedService;

  // Test data references from seed data
  const ELIGIBLE_USER_ID = 'b1234567-e89b-12d3-a456-426614174001'; // Category A
  const INELIGIBLE_USER_ID = 'b1234567-e89b-12d3-a456-426614174002'; // Category B
  const EDGE_CASE_USER_ID = 'b1234567-e89b-12d3-a456-426614174003'; // Borderline

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: process.env.DATABASE_HOST || 'localhost',
          port: parseInt(process.env.DATABASE_PORT || '5432'),
          username: process.env.DATABASE_USERNAME || 'postgres',
          password: process.env.DATABASE_PASSWORD || 'password',
          database: process.env.DATABASE_NAME || 'refund_system_test',
          entities: [User, Order, Ticket, CoachCall],
          synchronize: true, // Use only in test environment
          dropSchema: true, // Clean slate for each test run
        }),
        EligibilityModule,
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    dataSource = module.get<DataSource>(DataSource);
    seedService = module.get<SeedService>(SeedService);

    // Seed test data
    await seedService.seedAll();
  });

  afterAll(async () => {
    await dataSource.dropDatabase();
    await app.close();
  });

  describe('Category A - Eligible Users', () => {
    it('should confirm eligible user meets all criteria', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/check/${ELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        userId: ELIGIBLE_USER_ID,
        isEligible: true,
        category: TicketCategory.A,
        eligibilityLevel: EligibilityLevel.FULLY_ELIGIBLE,
        overallScore: expect.any(Number),
      });

      // Should have passing results for all critical rules
      expect(response.body.data.ruleResults).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ruleName: 'Previous Refund Check',
            passed: true,
          }),
          expect.objectContaining({
            ruleName: 'Kit Requirements Check',
            passed: true,
          }),
          expect.objectContaining({
            ruleName: 'Coach Calls Check',
            passed: true,
          }),
        ]),
      );

      expect(response.body.data.ineligibilityReasons).toHaveLength(0);
      expect(response.body.data.overallScore).toBeGreaterThan(70);
    });

    it('should return Category A for eligible user category check', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/category/${ELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: ELIGIBLE_USER_ID,
        category: TicketCategory.A,
        isEligible: true,
        reasoning: expect.stringContaining('meets all eligibility criteria'),
      });
    });

    it('should return empty ineligibility reasons for eligible user', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/reasons/${ELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: ELIGIBLE_USER_ID,
        isEligible: true,
        reasons: [],
        detailedReasons: [],
      });
    });
  });

  describe('Category B - Ineligible Users', () => {
    it('should confirm ineligible user fails critical criteria', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/check/${INELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: INELIGIBLE_USER_ID,
        isEligible: false,
        category: TicketCategory.B,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
      });

      // Should have at least one failing critical rule
      const failedRules = response.body.data.ruleResults.filter(
        (result: any) => !result.passed,
      );
      expect(failedRules.length).toBeGreaterThan(0);

      expect(response.body.data.ineligibilityReasons.length).toBeGreaterThan(0);
      expect(response.body.data.overallScore).toBeLessThan(60);
    });

    it('should return Category B for ineligible user category check', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/category/${INELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: INELIGIBLE_USER_ID,
        category: TicketCategory.B,
        isEligible: false,
        reasoning: expect.stringMatching(
          /previous refund|kit requirements|coach calls/i,
        ),
      });
    });

    it('should return detailed ineligibility reasons', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/reasons/${INELIGIBLE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: INELIGIBLE_USER_ID,
        isEligible: false,
        reasons: expect.arrayContaining([expect.any(String)]),
        detailedReasons: expect.arrayContaining([
          expect.objectContaining({
            ruleType: expect.any(String),
            ruleName: expect.any(String),
            reason: expect.any(String),
            details: expect.any(Object),
          }),
        ]),
      });

      expect(response.body.data.reasons.length).toBeGreaterThan(0);
      expect(response.body.data.detailedReasons.length).toBeGreaterThan(0);
    });
  });

  describe('Bulk Operations with Real Data', () => {
    it('should process bulk eligibility check with mixed results', async () => {
      const userIds = [ELIGIBLE_USER_ID, INELIGIBLE_USER_ID, EDGE_CASE_USER_ID];

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send({
          userIds,
          includeDetails: true,
        })
        .expect(200);

      expect(response.body.data).toMatchObject({
        totalProcessed: 3,
        eligibleUsers: expect.any(Number),
        ineligibleUsers: expect.any(Number),
        results: expect.arrayContaining([
          expect.objectContaining({
            userId: ELIGIBLE_USER_ID,
            isEligible: true,
            category: TicketCategory.A,
          }),
          expect.objectContaining({
            userId: INELIGIBLE_USER_ID,
            isEligible: false,
            category: TicketCategory.B,
          }),
        ]),
      });

      // Verify totals add up
      const { eligibleUsers, ineligibleUsers, totalProcessed } = response.body.data;
      expect(eligibleUsers + ineligibleUsers).toBe(totalProcessed);
      expect(totalProcessed).toBe(3);
    });

    it('should handle bulk check with includeDetails=false efficiently', async () => {
      const userIds = [ELIGIBLE_USER_ID, INELIGIBLE_USER_ID];

      const startTime = Date.now();

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send({
          userIds,
          includeDetails: false,
        })
        .expect(200);

      const endTime = Date.now();
      const processingTime = endTime - startTime;

      // Should process quickly without detailed rule results
      expect(processingTime).toBeLessThan(5000); // 5 seconds max
      expect(response.body.data.totalProcessed).toBe(2);

      // Results should not include detailed rule results
      response.body.data.results.forEach((result: any) => {
        expect(result.ruleResults).toBeUndefined();
        expect(result.context).toBeUndefined();
      });
    });
  });

  describe('Specific Rule Validation with Real Data', () => {
    it('should validate Previous Refund rule for eligible user', async () => {
      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send({
          userId: ELIGIBLE_USER_ID,
          ruleType: 'PREVIOUS_REFUND',
        })
        .expect(200);

      expect(response.body.data).toMatchObject({
        ruleName: 'Previous Refund Check',
        passed: true,
        score: expect.any(Number),
        weight: 25,
        message: expect.stringContaining('previous refund'),
        details: expect.objectContaining({
          hasPreviousRefund: false,
        }),
      });
    });

    it('should validate Kit Requirements rule for user with complete kits', async () => {
      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send({
          userId: ELIGIBLE_USER_ID,
          ruleType: 'KIT_REQUIREMENTS',
        })
        .expect(200);

      expect(response.body.data).toMatchObject({
        ruleName: 'Kit Requirements Check',
        passed: true,
        score: expect.any(Number),
        weight: 20,
        details: expect.objectContaining({
          requiredKits: expect.any(Number),
          receivedKits: expect.any(Number),
          treatmentPeriod: expect.any(Number),
        }),
      });
    });

    it('should validate Coach Calls rule for user with sufficient calls', async () => {
      const response = await request(app.getHttpServer())
        .post('/eligibility/validate-rule')
        .send({
          userId: ELIGIBLE_USER_ID,
          ruleType: 'COACH_CALLS',
        })
        .expect(200);

      expect(response.body.data).toMatchObject({
        ruleName: 'Coach Calls Check',
        passed: true,
        score: expect.any(Number),
        weight: 15,
        details: expect.objectContaining({
          requiredCalls: 3,
          completedCalls: expect.any(Number),
        }),
      });

      expect(response.body.data.details.completedCalls).toBeGreaterThanOrEqual(3);
    });
  });

  describe('System Statistics with Real Data', () => {
    it('should return accurate eligibility statistics', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/stats')
        .expect(200);

      expect(response.body.data).toMatchObject({
        totalUsers: expect.any(Number),
        eligibleUsers: expect.any(Number),
        ineligibleUsers: expect.any(Number),
        eligibilityRate: expect.any(Number),
        categoryBreakdown: {
          [TicketCategory.A]: expect.any(Number),
          [TicketCategory.B]: expect.any(Number),
        },
        ruleFailureStats: expect.any(Object),
        averageScore: expect.any(Number),
        lastUpdated: expect.any(String),
      });

      // Verify data consistency
      const { totalUsers, eligibleUsers, ineligibleUsers, eligibilityRate } =
        response.body.data;
      expect(eligibleUsers + ineligibleUsers).toBe(totalUsers);
      expect(eligibilityRate).toBe((eligibleUsers / totalUsers) * 100);
      expect(eligibilityRate).toBeGreaterThanOrEqual(0);
      expect(eligibilityRate).toBeLessThanOrEqual(100);
    });

    it('should return statistics with date range filter', async () => {
      const today = new Date();
      const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

      const response = await request(app.getHttpServer())
        .get(
          `/eligibility/stats?startDate=${lastWeek.toISOString()}&endDate=${today.toISOString()}`,
        )
        .expect(200);

      expect(response.body.data).toMatchObject({
        totalUsers: expect.any(Number),
        eligibilityRate: expect.any(Number),
        lastUpdated: expect.any(String),
      });
    });
  });

  describe('Available Rules and Metadata', () => {
    it('should return all available eligibility rules', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/rules')
        .expect(200);

      expect(response.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ruleType: 'PREVIOUS_REFUND',
            name: 'Previous Refund Check',
            description: expect.stringContaining('previous refund'),
            weight: 25,
            isCritical: true,
          }),
          expect.objectContaining({
            ruleType: 'KIT_REQUIREMENTS',
            name: 'Kit Requirements Check',
            description: expect.stringContaining('kit'),
            weight: 20,
            isCritical: true,
          }),
          expect.objectContaining({
            ruleType: 'COACH_CALLS',
            name: 'Coach Calls Check',
            description: expect.stringContaining('coach calls'),
            weight: 15,
            isCritical: true,
          }),
        ]),
      );

      // Should have at least 3 rules (core critical rules)
      expect(response.body.data.length).toBeGreaterThanOrEqual(3);
    });

    it('should filter critical rules correctly', async () => {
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

      // All returned rules should be critical
      response.body.data.forEach((rule: any) => {
        expect(rule.isCritical).toBe(true);
      });
    });
  });

  describe('Health Check and System Status', () => {
    it('should return healthy status when all systems operational', async () => {
      const response = await request(app.getHttpServer())
        .get('/eligibility/health')
        .expect(200);

      expect(response.body.data).toMatchObject({
        status: 'healthy',
        timestamp: expect.any(String),
        version: expect.any(String),
        dependencies: expect.objectContaining({
          database: 'connected',
        }),
        systemMetrics: expect.objectContaining({
          memoryUsage: expect.any(Number),
          cpuUsage: expect.any(Number),
          uptime: expect.any(Number),
        }),
      });

      expect(response.body.data.systemMetrics.memoryUsage).toBeGreaterThan(0);
      expect(response.body.data.systemMetrics.cpuUsage).toBeGreaterThanOrEqual(0);
      expect(response.body.data.systemMetrics.uptime).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases and Data Validation', () => {
    it('should handle user with borderline eligibility correctly', async () => {
      const response = await request(app.getHttpServer())
        .get(`/eligibility/check/${EDGE_CASE_USER_ID}`)
        .expect(200);

      expect(response.body.data).toMatchObject({
        userId: EDGE_CASE_USER_ID,
        isEligible: expect.any(Boolean),
        category: expect.stringMatching(/^[AB]$/),
        overallScore: expect.any(Number),
        eligibilityLevel: expect.any(String),
      });

      // Score should be in borderline range (40-70)
      expect(response.body.data.overallScore).toBeGreaterThan(30);
      expect(response.body.data.overallScore).toBeLessThan(80);
    });

    it('should validate data consistency across multiple requests', async () => {
      // Make multiple requests for the same user
      const requests = await Promise.all([
        request(app.getHttpServer()).get(`/eligibility/check/${ELIGIBLE_USER_ID}`),
        request(app.getHttpServer()).get(`/eligibility/category/${ELIGIBLE_USER_ID}`),
        request(app.getHttpServer()).get(`/eligibility/reasons/${ELIGIBLE_USER_ID}`),
      ]);

      const [checkResponse, categoryResponse, reasonsResponse] = requests;

      // All should succeed
      expect(checkResponse.status).toBe(200);
      expect(categoryResponse.status).toBe(200);
      expect(reasonsResponse.status).toBe(200);

      // Data should be consistent
      expect(checkResponse.body.data.isEligible).toBe(
        categoryResponse.body.data.isEligible,
      );
      expect(checkResponse.body.data.category).toBe(
        categoryResponse.body.data.category,
      );
      expect(checkResponse.body.data.isEligible).toBe(
        reasonsResponse.body.data.isEligible,
      );
    });

    it('should handle non-existent user ID gracefully', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      const response = await request(app.getHttpServer())
        .get(`/eligibility/check/${nonExistentId}`)
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        error: expect.objectContaining({
          message: expect.stringContaining('User not found'),
        }),
      });
    });

    it('should validate UUID format for all user ID parameters', async () => {
      const invalidUuid = 'not-a-valid-uuid';

      const endpoints = [
        `/eligibility/check/${invalidUuid}`,
        `/eligibility/category/${invalidUuid}`,
        `/eligibility/reasons/${invalidUuid}`,
      ];

      for (const endpoint of endpoints) {
        const response = await request(app.getHttpServer())
          .get(endpoint)
          .expect(400);

        expect(response.body).toMatchObject({
          success: false,
          error: expect.objectContaining({
            message: expect.stringContaining('Validation failed'),
          }),
        });
      }
    });
  });

  describe('Performance and Load Testing', () => {
    it('should handle multiple concurrent eligibility checks', async () => {
      const userIds = [ELIGIBLE_USER_ID, INELIGIBLE_USER_ID, EDGE_CASE_USER_ID];
      const concurrentRequests = userIds.map((userId) =>
        request(app.getHttpServer()).get(`/eligibility/check/${userId}`),
      );

      const startTime = Date.now();
      const responses = await Promise.all(concurrentRequests);
      const endTime = Date.now();

      // All should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
      });

      // Should complete within reasonable time
      expect(endTime - startTime).toBeLessThan(10000); // 10 seconds max
    });

    it('should handle large bulk eligibility check efficiently', async () => {
      // Create array of user IDs for bulk testing
      const userIds = Array(10).fill(null).map((_, i) => 
        i % 3 === 0 ? ELIGIBLE_USER_ID : 
        i % 3 === 1 ? INELIGIBLE_USER_ID : EDGE_CASE_USER_ID
      );

      const startTime = Date.now();

      const response = await request(app.getHttpServer())
        .post('/eligibility/bulk-check')
        .send({
          userIds,
          includeDetails: false,
        })
        .expect(200);

      const endTime = Date.now();
      const processingTime = endTime - startTime;

      expect(response.body.data.totalProcessed).toBe(10);
      expect(processingTime).toBeLessThan(15000); // 15 seconds max for 10 users

      // Verify performance metrics
      expect(processingTime / userIds.length).toBeLessThan(1500); // < 1.5s per user
    });
  });
});
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TicketCategory } from '../common/enums';
import { EligibilityRuleFactory } from './factories/eligibility-rule.factory';
import { EligibilityAssessmentBuilder } from './builders/eligibility-assessment.builder';
import { User } from '../users/entities/user.entity';
import { Order } from '../orders/entities/order.entity';
import { CoachCall } from '../users/entities/coach-call.entity';
import {
  EligibilityAssessment,
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
  EligibilityLevel,
  IEligibilityService,
  UserEligibilityData,
  OrderEligibilityData,
  CoachCallData,
} from './interfaces/eligibility.interfaces';

/**
 * EligibilityService - Core service for refund eligibility assessment
 * Implements enterprise patterns: Strategy, Factory, and Builder
 */
@Injectable()
export class EligibilityService implements IEligibilityService {
  private readonly logger = new Logger(EligibilityService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(CoachCall)
    private readonly coachCallRepository: Repository<CoachCall>,
    private readonly factory: EligibilityRuleFactory,
    private readonly builder: EligibilityAssessmentBuilder,
  ) {}

  /**
   * Main eligibility assessment method
   */
  async checkEligibility(userId: string): Promise<EligibilityAssessment> {
    try {
      this.logger.log(`Starting eligibility check for user: ${userId}`);

      // Step 1: Get user context data
      const context = await this.getEligibilityContext(userId);

      // Step 2: Get all eligibility rules
      const rules = this.factory.createAllRules();

      // Step 3: Execute rules and collect results
      const ruleResults: EligibilityRuleResult[] = [];

      this.logger.log(
        `Executing ${rules.length} eligibility rules for user ${userId}`,
      );

      for (const rule of rules) {
        try {
          const result = await rule.validate(context);
          ruleResults.push(result);

          this.logger.log(
            `Rule "${result.ruleName}": ${result.passed ? 'PASSED' : 'FAILED'} (Score: ${result.score}, Critical: ${result.criticalFailure || false})`,
          );

          // Check if we should exit early for critical failures
          if (result.criticalFailure && this.shouldExitEarly(result)) {
            this.logger.warn(
              `Early exit due to critical failure in rule: ${result.ruleName}`,
            );
            break;
          }
        } catch (error) {
          this.logger.error(`Rule ${rule.constructor.name} failed:`, error);
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error';
          ruleResults.push({
            ruleName: rule.constructor.name,
            passed: false,
            score: 0,
            message: `Rule execution failed: ${errorMessage}`,
            details: { error: errorMessage },
            criticalFailure: true,
          });
          break;
        }
      }

      this.logger.log(
        `Rule execution completed. Results: ${ruleResults.length} rules evaluated`,
      );

      // Log rule results summary
      const passedRules = ruleResults.filter((r) => r.passed);
      const failedRules = ruleResults.filter((r) => !r.passed);
      const criticalFailures = ruleResults.filter(
        (r) => r.criticalFailure && !r.passed,
      );

      this.logger.log(
        `Rule Summary - Passed: ${passedRules.length}, Failed: ${failedRules.length}, Critical Failures: ${criticalFailures.length}`,
      );

      if (criticalFailures.length > 0) {
        this.logger.warn(
          `Critical rule failures: ${criticalFailures.map((r) => r.ruleName).join(', ')}`,
        );
      }

      // Step 4: Build final assessment using enhanced builder with context
      const assessment = this.builder
        .reset()
        .setUserId(userId)
        .setContext(context)
        .setRuleResults(ruleResults)
        .build();

      this.logger.log(
        `Assessment completed - Eligible: ${assessment.isEligible}, Category: ${assessment.category}, Score: ${assessment.overallScore}`,
      );

      this.logger.log(
        `Eligibility check completed for user ${userId}: ${assessment.isEligible ? 'ELIGIBLE' : 'INELIGIBLE'} (Category ${assessment.category})`,
      );

      return assessment;
    } catch (error) {
      this.logger.error(`Eligibility check failed for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get detailed ineligibility reasons for a user
   */
  async getIneligibilityReason(userId: string): Promise<string[]> {
    const assessment = await this.checkEligibility(userId);
    return assessment.ineligibilityReasons || [];
  }

  /**
   * Classify user into Category A or Category B
   */
  async classifyUser(userId: string): Promise<TicketCategory> {
    const assessment = await this.checkEligibility(userId);
    return assessment.category;
  }

  /**
   * Validate a specific eligibility rule for debugging/testing
   */
  async validateSpecificRule(
    userId: string,
    ruleType: EligibilityRuleType,
  ): Promise<EligibilityRuleResult> {
    try {
      const rule = this.factory.createRule(ruleType);
      const userData = await this.getEligibilityContext(userId);
      const result = await rule.validate(userData);

      this.logger.debug(
        `Rule ${ruleType} validation for user ${userId}: ${result.passed ? 'PASSED' : 'FAILED'}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `Specific rule validation failed for ${ruleType}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Get comprehensive context data for eligibility assessment
   */
  async getEligibilityContext(userId: string): Promise<EligibilityContext> {
    try {
      // Fetch user data
      const user = await this.userRepository.findOne({
        where: { id: userId },
      });

      if (!user) {
        throw new Error(`User with ID ${userId} not found`);
      }

      // Build user eligibility data
      const userData: UserEligibilityData = {
        id: user.id,
        name: user.name,
        email: user.email,
        treatmentStartDate: user.treatmentStartDate,
        treatmentPeriodMonths: user.treatmentPeriodMonths,
        totalCoachCalls: user.totalCoachCalls,
        hasPreviousRefund: user.hasPreviousRefund,
        lastRefundDate: user.lastRefundDate,
        totalRefundReceived: parseFloat(user.totalRefundReceived.toString()),
        isActive: user.isActive,
      };

      // Fetch detailed order data
      const orders = await this.orderRepository.find({
        where: { userId },
        relations: ['items'],
        order: { createdAt: 'DESC' },
      });

      console.log(
        `🔍 [Service] Found ${orders.length} orders for user ${userId}`,
      );
      console.log(
        `🔍 [Service] Orders:`,
        orders.map((o) => ({
          id: o.id,
          status: o.status,
          deliveredAt: o.deliveredAt,
          productCount: o.productCount,
          isValidKit: o.isValidKit,
          orderDate: o.orderDate,
        })),
      );

      const orderData: OrderEligibilityData[] = orders.map((order) => ({
        id: order.id,
        orderNumber: `ORD-${order.id}`,
        orderDate: new Date(order.orderDate),
        deliveredAt: order.deliveredAt
          ? new Date(order.deliveredAt)
          : undefined,
        status: order.status,
        totalAmount: parseFloat(order.totalAmount.toString()),
        productCount: order.productCount,
        paymentMethod: 'CARD', // Default value
        isValidKit: order.productCount >= 3,
        items: [], // Will be populated when OrderItem entity is properly integrated
        daysSinceOrder: order.orderDate
          ? Math.floor(
              (Date.now() - new Date(order.orderDate).getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : 0,
        daysSinceDelivery: order.deliveredAt
          ? Math.floor(
              (Date.now() - new Date(order.deliveredAt).getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : null,
      }));

      // Fetch coach call data
      const coachCalls = await this.coachCallRepository.find({
        where: { userId },
        order: { createdAt: 'DESC' }, // Fixed order property
      });

      const coachCallData: CoachCallData[] = coachCalls.map((call) => ({
        id: call.id,
        callDate: call.createdAt, // Using createdAt as placeholder
        scheduledAt: call.createdAt,
        status: call.status,
        duration: call.duration || 0,
        isCompleted: call.status === 'COMPLETED',
      }));

      return {
        userId,
        user: userData,
        orders: orderData,
        coachCalls: coachCallData,
        previousTickets: [], // Will be implemented later when Ticket entity is available
        currentDate: new Date(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to build eligibility context for user ${userId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Bulk eligibility check with controlled concurrency
   */
  async bulkCheckEligibility(
    userIds: string[],
    concurrency: number = 5,
  ): Promise<EligibilityAssessment[]> {
    try {
      const results: EligibilityAssessment[] = [];
      const chunks = this.chunkArray(userIds, concurrency);

      for (const chunk of chunks) {
        const chunkPromises = chunk.map((userId) =>
          this.checkEligibility(userId).catch((error) => {
            this.logger.error(`Bulk check failed for user ${userId}:`, error);
            const errorMessage =
              error instanceof Error ? error.message : 'Unknown error';
            return this.createFailedAssessment(userId, errorMessage);
          }),
        );

        const chunkResults = await Promise.all(chunkPromises);
        results.push(...chunkResults);
      }

      return results;
    } catch (error) {
      this.logger.error('Bulk eligibility check failed:', error);
      throw error;
    }
  }

  /**
   * Get rule metadata for documentation/debugging
   */
  getRuleMetadata(): Array<{
    ruleType: EligibilityRuleType;
    name: string;
    description: string;
    weight: number;
    isCritical: boolean;
  }> {
    return [
      {
        ruleType: EligibilityRuleType.PREVIOUS_REFUND,
        name: 'Previous Refund Check',
        description: 'Ensures user has not received a previous refund',
        weight: 25,
        isCritical: true,
      },
      {
        ruleType: EligibilityRuleType.KIT_REQUIREMENTS,
        name: 'Kit Requirements Check',
        description: 'Validates minimum required kit deliveries',
        weight: 20,
        isCritical: true,
      },
      {
        ruleType: EligibilityRuleType.COACH_CALLS,
        name: 'Coach Calls Check',
        description: 'Ensures minimum coach call participation',
        weight: 15,
        isCritical: false,
      },
    ];
  }

  /**
   * Get eligibility statistics for analytics
   */
  getEligibilityStats(): Promise<{
    totalAssessments: number;
    eligibleCount: number;
    ineligibleCount: number;
    categoryACount: number;
    categoryBCount: number;
    averageScore: number;
    commonFailureReasons: Array<{
      reason: string;
      count: number;
      percentage: number;
    }>;
    rulePerformance: Array<{
      rule: string;
      passRate: number;
      failureCount: number;
    }>;
  }> {
    return Promise.resolve({
      totalAssessments: 0,
      eligibleCount: 0,
      ineligibleCount: 0,
      categoryACount: 0,
      categoryBCount: 0,
      averageScore: 0,
      commonFailureReasons: [],
      rulePerformance: [],
    });
  }

  /**
   * Health check for the eligibility service
   */
  async healthCheck(): Promise<{
    status: string;
    timestamp: Date;
    dependencies: Record<string, string>;
  }> {
    try {
      await this.userRepository.query('SELECT 1');

      return {
        status: 'healthy',
        timestamp: new Date(),
        dependencies: {
          database: 'connected',
          factory: 'initialized',
          builder: 'initialized',
        },
      };
    } catch (error) {
      this.logger.error('Health check failed:', error);
      return {
        status: 'unhealthy',
        timestamp: new Date(),
        dependencies: {
          database: 'disconnected',
          factory: 'unknown',
          builder: 'unknown',
        },
      };
    }
  }

  // Helper methods
  private shouldExitEarly(result: EligibilityRuleResult): boolean {
    const criticalRules = ['Previous Refund Check', 'Kit Requirements Check'];
    return (
      Boolean(result.criticalFailure) && criticalRules.includes(result.ruleName)
    );
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  private createFailedAssessment(
    userId: string,
    errorMessage: string,
  ): EligibilityAssessment {
    try {
      return this.builder
        .reset()
        .setUserId(userId)
        .setEligible(false)
        .setCategory(TicketCategory.B)
        .setOverallScore(0)
        .setEligibilityLevel(EligibilityLevel.INELIGIBLE)
        .addIneligibilityReason(`Assessment failed: ${errorMessage}`)
        .addRecommendation('Contact support for assistance')
        .build();
    } catch (buildError) {
      // Fallback: create assessment manually if builder fails
      this.logger.error(
        'Builder failed, creating fallback assessment:',
        buildError,
      );
      return {
        userId,
        isEligible: false,
        category: TicketCategory.B,
        overallScore: 0,
        eligibilityLevel: EligibilityLevel.INELIGIBLE,
        ruleResults: [],
        ineligibilityReasons: [`Assessment failed: ${errorMessage}`],
        recommendations: ['Contact support for assistance'],
        assessedAt: new Date(),
        context: {
          treatmentDays: 0,
          deliveredKitCount: 0,
          validKitCount: 0,
          totalAmountSpent: 0,
          coachCallCount: 0,
          previousRefundCount: 0,
          daysSinceLastOrder: 0,
          treatmentPeriodMonths: 0,
          requiredKitCount: 0,
          eligibilityTimeframe: {
            startDate: new Date(),
            endDate: new Date(),
            remainingDays: 0,
          },
        },
      };
    }
  }
}

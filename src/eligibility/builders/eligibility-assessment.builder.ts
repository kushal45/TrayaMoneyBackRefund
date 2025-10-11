import { Injectable } from '@nestjs/common';
import { TicketCategory } from '../../common/enums';
import {
  EligibilityAssessment,
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityLevel,
  EligibilityContextSummary,
} from '../interfaces/eligibility.interfaces';

/**
 * EligibilityAssessmentBuilder - Builder Pattern Implementation
 * Constructs complex EligibilityAssessment objects step by step
 */
@Injectable()
export class EligibilityAssessmentBuilder {
  private assessment: Partial<EligibilityAssessment> = {};

  /**
   * Reset builder to initial state
   */
  reset(): this {
    this.assessment = {
      assessedAt: new Date(),
      ruleResults: [],
      ineligibilityReasons: [],
      recommendations: [],
      context: this.createEmptyContextSummary(),
    };
    return this;
  }

  /**
   * Set the eligibility context and automatically derive summary
   */
  setContext(context: EligibilityContext): this {
    this.assessment.context = this.contextToSummary(context);
    return this;
  }

  /**
   * Convert full EligibilityContext to EligibilityContextSummary
   */
  private contextToSummary(
    context: EligibilityContext,
  ): EligibilityContextSummary {
    // Calculate treatment days
    const treatmentStartDate = context.user.treatmentStartDate;
    const treatmentDays = Math.floor(
      (context.currentDate.getTime() - new Date(treatmentStartDate).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    // Calculate delivered and valid kit counts
    const deliveredOrders = context.orders.filter(
      (order) => order.deliveredAt && order.status === 'DELIVERED',
    );
    const deliveredKitCount = deliveredOrders.length;
    const validKitCount = deliveredOrders.filter(
      (order) => order.isValidKit,
    ).length;

    // Calculate total amount spent
    const totalAmountSpent = context.orders
      .filter((order) => order.status === 'DELIVERED')
      .reduce((sum, order) => sum + order.totalAmount, 0);

    // Calculate coach call count (completed calls only)
    const coachCallCount = context.coachCalls.filter(
      (call) => call.status === 'COMPLETED',
    ).length;

    // Calculate previous refund count
    const previousRefundCount = context.previousTickets.filter(
      (ticket) =>
        ticket.approvedRefundAmount && ticket.approvedRefundAmount > 0,
    ).length;

    // Calculate days since last order
    const lastOrder = context.orders
      .filter((order) => order.orderDate)
      .sort((a, b) => b.orderDate.getTime() - a.orderDate.getTime())[0];

    const daysSinceLastOrder = lastOrder
      ? Math.floor(
          (context.currentDate.getTime() - lastOrder.orderDate.getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : 0;

    // Calculate required kit count based on treatment period
    const treatmentPeriodMonths = context.user.treatmentPeriodMonths;
    let requiredKitCount = 0;
    if (treatmentPeriodMonths <= 6) {
      requiredKitCount = 5;
    } else if (treatmentPeriodMonths <= 9) {
      requiredKitCount = 8;
    } else {
      requiredKitCount = 12;
    }

    // Calculate eligibility timeframe
    const startDate = treatmentStartDate;
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + treatmentPeriodMonths + 1); // +1 month grace period

    const remainingDays = Math.max(
      0,
      Math.floor(
        (endDate.getTime() - context.currentDate.getTime()) /
          (1000 * 60 * 60 * 24),
      ),
    );

    return {
      treatmentDays,
      deliveredKitCount,
      validKitCount,
      totalAmountSpent,
      coachCallCount,
      previousRefundCount,
      daysSinceLastOrder,
      treatmentPeriodMonths,
      requiredKitCount,
      eligibilityTimeframe: {
        startDate,
        endDate,
        remainingDays,
      },
    };
  }

  private createEmptyContextSummary(): EligibilityContextSummary {
    return {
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
    };
  }

  /**
   * Set the user ID for the assessment
   */
  setUserId(userId: string): this {
    this.assessment.userId = userId;
    return this;
  }

  /**
   * Set whether the user is eligible
   */
  setEligible(isEligible: boolean): this {
    this.assessment.isEligible = isEligible;
    return this;
  }

  /**
   * Set the user category (A or B)
   */
  setCategory(category: TicketCategory): this {
    this.assessment.category = category;
    return this;
  }

  /**
   * Set the overall score
   */
  setOverallScore(score: number): this {
    this.assessment.overallScore = Math.max(0, Math.min(100, score));
    return this;
  }

  /**
   * Set the eligibility level
   */
  setEligibilityLevel(level?: EligibilityLevel): this {
    if (level) {
      this.assessment.eligibilityLevel = level;
    } else {
      // Determine level based on current assessment state
      if (this.assessment.isEligible) {
        const score = this.assessment.overallScore || 0;
        if (score >= 90) {
          this.assessment.eligibilityLevel = EligibilityLevel.FULLY_ELIGIBLE;
        } else if (score >= 70) {
          this.assessment.eligibilityLevel =
            EligibilityLevel.CONDITIONALLY_ELIGIBLE;
        } else {
          this.assessment.eligibilityLevel = EligibilityLevel.BORDERLINE;
        }
      } else {
        this.assessment.eligibilityLevel = EligibilityLevel.INELIGIBLE;
      }
    }
    return this;
  }

  /**
   * Set rule results
   */
  setRuleResults(results: EligibilityRuleResult[]): this {
    this.assessment.ruleResults = results;
    this.calculateEligibility();
    this.calculateOverallScore();
    this.determineCategory();
    this.setEligibilityLevel();
    this.generateRecommendations();
    return this;
  }

  /**
   * Add an ineligibility reason
   */
  addIneligibilityReason(reason: string): this {
    if (!this.assessment.ineligibilityReasons) {
      this.assessment.ineligibilityReasons = [];
    }
    this.assessment.ineligibilityReasons.push(reason);
    return this;
  }

  /**
   * Add a recommendation
   */
  addRecommendation(recommendation: string): this {
    if (!this.assessment.recommendations) {
      this.assessment.recommendations = [];
    }
    this.assessment.recommendations.push(recommendation);
    return this;
  }

  /**
   * Calculate eligibility based on rule results
   */
  private calculateEligibility(): void {
    if (
      !this.assessment.ruleResults ||
      this.assessment.ruleResults.length === 0
    ) {
      this.assessment.isEligible = false;
      this.addIneligibilityReason('No eligibility rules were evaluated');
      console.log('🔍 [Builder] No rules evaluated - setting ineligible');
      return;
    }

    const failedCriticalRules = this.assessment.ruleResults.filter(
      (rule) => rule.criticalFailure && !rule.passed,
    );

    console.log(
      `🔍 [Builder] Rule analysis: ${this.assessment.ruleResults.length} total rules`,
    );
    console.log(
      `🔍 [Builder] Critical failures: ${failedCriticalRules.length}`,
    );

    if (failedCriticalRules.length > 0) {
      this.assessment.isEligible = false;
      console.log(
        `🔍 [Builder] INELIGIBLE due to critical failures: ${failedCriticalRules.map((r) => r.ruleName).join(', ')}`,
      );
      failedCriticalRules.forEach((rule) => {
        this.addIneligibilityReason(rule.message);
      });
    } else {
      const passedRules = this.assessment.ruleResults.filter(
        (rule) => rule.passed,
      );
      const passRate = passedRules.length / this.assessment.ruleResults.length;

      console.log(
        `🔍 [Builder] Passed rules: ${passedRules.length}/${this.assessment.ruleResults.length} (${Math.round(passRate * 100)}%)`,
      );
      console.log(`🔍 [Builder] Required pass rate: 60%`);

      this.assessment.isEligible = passRate >= 0.6; // 60% pass rate required

      console.log(
        `🔍 [Builder] Final eligibility: ${this.assessment.isEligible ? 'ELIGIBLE' : 'INELIGIBLE'}`,
      );

      if (!this.assessment.isEligible) {
        const failedRules = this.assessment.ruleResults.filter(
          (rule) => !rule.passed,
        );
        console.log(
          `🔍 [Builder] Failed rules (${failedRules.length}): ${failedRules.map((r) => r.ruleName).join(', ')}`,
        );
        failedRules.forEach((rule) => {
          this.addIneligibilityReason(rule.message);
        });
      }
    }
  }

  /**
   * Calculate overall score based on rule results
   */
  private calculateOverallScore(): void {
    if (
      !this.assessment.ruleResults ||
      this.assessment.ruleResults.length === 0
    ) {
      this.assessment.overallScore = 0;
      return;
    }

    let totalScore = 0;
    let totalWeight = 0;

    const ruleWeights: Record<string, number> = {
      'Previous Refund Check': 25,
      'Kit Requirements Check': 20,
      'Coach Calls Check': 15,
      'Delivery Timeframes Check': 15,
      'Ticket Timing Check': 10,
      'Kit Validation Check': 10,
      'Treatment Duration Check': 5,
    };

    for (const result of this.assessment.ruleResults) {
      const weight = ruleWeights[result.ruleName] || 1;
      totalScore += result.score * weight;
      totalWeight += weight;
    }

    this.assessment.overallScore =
      totalWeight > 0 ? Math.round(totalScore / totalWeight) : 0;
  }

  /**
   * Determine category based on eligibility and score
   */
  private determineCategory(): void {
    console.log(`🔍 [Builder] Determining category...`);
    console.log(`🔍 [Builder] isEligible: ${this.assessment.isEligible}`);
    console.log(
      `🔍 [Builder] ineligibilityReasons count: ${this.assessment.ineligibilityReasons?.length || 0}`,
    );

    if (this.assessment.isEligible) {
      this.assessment.category = TicketCategory.A;
      console.log(`🔍 [Builder] Set category to: CATEGORY_A`);
    } else {
      this.assessment.category = TicketCategory.B;
      console.log(`🔍 [Builder] Set category to: CATEGORY_B`);
      console.log(
        `🔍 [Builder] Ineligibility reasons: ${this.assessment.ineligibilityReasons?.join('; ') || 'None'}`,
      );
    }
  }

  /**
   * Generate recommendations based on assessment results
   */
  private generateRecommendations(): void {
    if (!this.assessment.ruleResults) {
      return;
    }

    const failedRules = this.assessment.ruleResults.filter(
      (rule) => !rule.passed,
    );

    if (failedRules.length === 0 && this.assessment.isEligible) {
      this.addRecommendation(
        'User meets all eligibility criteria for refund processing.',
      );
      return;
    }

    // Generate specific recommendations based on failed rules
    failedRules.forEach((rule) => {
      switch (rule.ruleName) {
        case 'Previous Refund Check':
          this.addRecommendation(
            'User has already received a refund and cannot receive another.',
          );
          break;
        case 'Kit Requirements Check':
          this.addRecommendation(
            'Complete all required kit deliveries for your treatment period.',
          );
          break;
        case 'Coach Calls Check':
          this.addRecommendation(
            'Schedule and complete at least 3 coach calls to qualify.',
          );
          break;
        default:
          this.addRecommendation(
            'Review specific requirement and take appropriate action.',
          );
      }
    });

    if (!this.assessment.isEligible) {
      this.addRecommendation(
        'Contact customer support for assistance with your refund request.',
      );
    }
  }

  /**
   * Build the final assessment object
   */
  build(): EligibilityAssessment {
    // Ensure all required fields are set
    if (!this.assessment.userId) {
      throw new Error('User ID is required to build assessment');
    }

    if (this.assessment.isEligible === undefined) {
      this.calculateEligibility();
    }

    if (this.assessment.overallScore === undefined) {
      this.calculateOverallScore();
    }

    if (!this.assessment.category) {
      this.determineCategory();
    }

    if (!this.assessment.eligibilityLevel) {
      this.setEligibilityLevel();
    }

    // Generate recommendations if none exist
    if (
      !this.assessment.recommendations ||
      this.assessment.recommendations.length === 0
    ) {
      this.generateRecommendations();
    }

    // Return a complete assessment
    return {
      userId: this.assessment.userId!,
      isEligible: this.assessment.isEligible!,
      category: this.assessment.category!,
      overallScore: this.assessment.overallScore!,
      eligibilityLevel: this.assessment.eligibilityLevel!,
      ruleResults: this.assessment.ruleResults || [],
      ineligibilityReasons: this.assessment.ineligibilityReasons || [],
      recommendations: this.assessment.recommendations || [],
      assessedAt: this.assessment.assessedAt!,
      context: this.assessment.context || this.createEmptyContextSummary(),
    };
  }
}

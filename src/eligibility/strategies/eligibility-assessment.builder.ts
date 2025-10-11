import { Injectable } from '@nestjs/common';
import { TicketCategory } from '../../common/enums';
import {
  IEligibilityAssessmentBuilder,
  EligibilityAssessment,
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityLevel,
  EligibilityContextSummary,
} from '../interfaces/eligibility.interfaces';

/**
 * Builder Pattern implementation for constructing eligibility assessments
 * Provides a fluent interface for building complex assessment objects
 */
@Injectable()
export class EligibilityAssessmentBuilder
  implements IEligibilityAssessmentBuilder
{
  private userId: string = '';
  private context?: EligibilityContext;
  private ruleResults: EligibilityRuleResult[] = [];
  private overallScore: number = 0;
  private category: TicketCategory = TicketCategory.B;
  private eligibilityLevel: EligibilityLevel = EligibilityLevel.INELIGIBLE;
  private ineligibilityReasons: string[] = [];
  private recommendations: string[] = [];

  setUserId(userId: string): IEligibilityAssessmentBuilder {
    this.userId = userId;
    return this;
  }

  setContext(context: EligibilityContext): IEligibilityAssessmentBuilder {
    this.context = context;
    return this;
  }

  addRuleResult(result: EligibilityRuleResult): IEligibilityAssessmentBuilder {
    this.ruleResults.push(result);
    return this;
  }

  calculateOverallScore(): IEligibilityAssessmentBuilder {
    if (this.ruleResults.length === 0) {
      this.overallScore = 0;
      return this;
    }

    // Calculate weighted score
    const totalWeight = this.ruleResults.reduce((sum, result) => {
      const rule = this.getRuleByName(result.ruleName);
      return sum + (rule?.weight || 1);
    }, 0);

    const weightedScore = this.ruleResults.reduce((sum, result) => {
      const rule = this.getRuleByName(result.ruleName);
      const weight = rule?.weight || 1;
      return sum + result.score * weight;
    }, 0);

    this.overallScore =
      totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;

    // Apply penalties for critical failures
    const criticalFailures = this.ruleResults.filter(
      (r) => r.criticalFailure,
    ).length;
    if (criticalFailures > 0) {
      this.overallScore = Math.min(this.overallScore, 25); // Cap at 25% for critical failures
    }

    return this;
  }

  determineCategory(): IEligibilityAssessmentBuilder {
    const criticalFailures = this.ruleResults.filter((r) => r.criticalFailure);
    const passedRules = this.ruleResults.filter((r) => r.passed);
    const totalRules = this.ruleResults.length;

    // Determine eligibility level first
    if (criticalFailures.length > 0) {
      this.eligibilityLevel = EligibilityLevel.DISQUALIFIED;
      this.category = TicketCategory.B;
    } else if (this.overallScore >= 85 && passedRules.length === totalRules) {
      this.eligibilityLevel = EligibilityLevel.FULLY_ELIGIBLE;
      this.category = TicketCategory.A;
    } else if (
      this.overallScore >= 70 &&
      passedRules.length >= totalRules * 0.8
    ) {
      this.eligibilityLevel = EligibilityLevel.CONDITIONALLY_ELIGIBLE;
      this.category = TicketCategory.A;
    } else if (this.overallScore >= 50) {
      this.eligibilityLevel = EligibilityLevel.BORDERLINE;
      this.category = TicketCategory.B;
    } else {
      this.eligibilityLevel = EligibilityLevel.INELIGIBLE;
      this.category = TicketCategory.B;
    }

    // Extract ineligibility reasons
    this.ineligibilityReasons = this.ruleResults
      .filter((r) => !r.passed)
      .map((r) => r.message);

    return this;
  }

  generateRecommendations(): IEligibilityAssessmentBuilder {
    this.recommendations = [];

    if (!this.context) {
      return this;
    }

    const failedRules = this.ruleResults.filter((r) => !r.passed);

    // Generate specific recommendations based on failed rules
    for (const rule of failedRules) {
      switch (rule.ruleName) {
        case 'Previous Refund Check':
          this.recommendations.push(
            'User has already received a refund and is not eligible for another one',
          );
          break;

        case 'Kit Requirements Check':
          const kitDeficit = rule.details?.kitDeficit || 0;
          if (kitDeficit > 0) {
            this.recommendations.push(
              `Complete ${kitDeficit} more kit orders to meet requirements`,
            );
            this.recommendations.push(
              'Ensure each order contains at least 3 products',
            );
          }
          break;

        case 'Coach Calls Check':
          const callDeficit = rule.details?.callDeficit || 0;
          if (callDeficit > 0) {
            this.recommendations.push(
              `Schedule ${callDeficit} more coach calls to meet minimum requirement`,
            );
            this.recommendations.push(
              'Ensure all scheduled calls are completed successfully',
            );
          }
          break;

        case 'Delivery Timeframes Check':
          if (rule.details?.isTimeframeExpired) {
            this.recommendations.push(
              'Delivery timeframe has expired - consider exceptional review',
            );
          } else {
            this.recommendations.push(
              'Complete remaining kit orders within the specified timeframe',
            );
          }
          break;

        case 'Ticket Timing Check':
          if (rule.details?.daysSinceLastOrder > 30) {
            this.recommendations.push(
              'Ticket raised outside the 30-day window after final kit order',
            );
          }
          break;

        case 'Kit Validation Check':
          this.recommendations.push(
            'Ensure all orders contain more than 3 products to qualify as valid kits',
          );
          break;

        case 'Treatment Duration Check':
          const remainingDays = rule.details?.remainingTreatmentDays || 0;
          if (remainingDays > 0) {
            this.recommendations.push(
              `Continue treatment for ${remainingDays} more days to meet minimum duration`,
            );
          }
          break;
      }
    }

    // General recommendations based on eligibility level
    switch (this.eligibilityLevel) {
      case EligibilityLevel.CONDITIONALLY_ELIGIBLE:
        this.recommendations.push(
          'User meets most criteria - consider manual review for approval',
        );
        break;
      case EligibilityLevel.BORDERLINE:
        this.recommendations.push(
          'User is borderline eligible - detailed case review recommended',
        );
        this.recommendations.push(
          'Consider providing alternative solutions (free kits, extended treatment)',
        );
        break;
      case EligibilityLevel.INELIGIBLE:
        this.recommendations.push('User does not meet eligibility criteria');
        this.recommendations.push('Provide alternative support options');
        break;
      case EligibilityLevel.DISQUALIFIED:
        this.recommendations.push('User has critical eligibility failures');
        break;
    }

    return this;
  }

  build(): EligibilityAssessment {
    if (!this.context) {
      throw new Error('Context must be set before building assessment');
    }

    const contextSummary = this.buildContextSummary();

    return {
      userId: this.userId,
      isEligible: this.category === TicketCategory.A,
      category: this.category,
      overallScore: this.overallScore,
      eligibilityLevel: this.eligibilityLevel,
      ruleResults: this.ruleResults,
      ineligibilityReasons: this.ineligibilityReasons,
      recommendations:
        this.recommendations.length > 0 ? this.recommendations : undefined,
      assessedAt: new Date(),
      context: contextSummary,
    };
  }

  private buildContextSummary(): EligibilityContextSummary {
    if (!this.context) {
      throw new Error('Context is required to build summary');
    }

    const { user, orders, coachCalls, currentDate } = this.context;

    const deliveredOrders =
      orders?.filter((o) => o.status === 'DELIVERED') || [];
    const validKits = deliveredOrders.filter((o) => o.isValidKit);
    const totalAmountSpent = deliveredOrders.reduce(
      (sum, o) => sum + o.totalAmount,
      0,
    );
    const treatmentDays = Math.ceil(
      Math.abs(
        currentDate.getTime() - new Date(user.treatmentStartDate).getTime(),
      ) /
        (1000 * 60 * 60 * 24),
    );

    let daysSinceLastOrder = 0;
    if (deliveredOrders.length > 0) {
      const lastOrder = deliveredOrders.reduce((latest, order) =>
        order.orderDate > latest.orderDate ? order : latest,
      );
      daysSinceLastOrder = Math.ceil(
        Math.abs(currentDate.getTime() - lastOrder.orderDate.getTime()) /
          (1000 * 60 * 60 * 24),
      );
    }

    const requiredKitCount = this.getRequiredKitCount(
      user.treatmentPeriodMonths,
    );
    const deliveryTimeframeMonths = this.getDeliveryTimeframe(
      user.treatmentPeriodMonths,
    );

    const eligibilityStartDate = user.treatmentStartDate;
    const eligibilityEndDate = new Date(eligibilityStartDate);
    eligibilityEndDate.setMonth(
      eligibilityEndDate.getMonth() + deliveryTimeframeMonths,
    );

    const remainingDays = Math.max(
      0,
      Math.ceil(
        (eligibilityEndDate.getTime() - currentDate.getTime()) /
          (1000 * 60 * 60 * 24),
      ),
    );

    return {
      treatmentDays,
      deliveredKitCount: deliveredOrders.length,
      validKitCount: validKits.length,
      totalAmountSpent,
      coachCallCount: coachCalls?.length || 0,
      previousRefundCount: user.hasPreviousRefund ? 1 : 0,
      daysSinceLastOrder,
      treatmentPeriodMonths: user.treatmentPeriodMonths,
      requiredKitCount,
      eligibilityTimeframe: {
        startDate: eligibilityStartDate,
        endDate: eligibilityEndDate,
        remainingDays,
      },
    };
  }

  private getRuleByName(ruleName: string): { weight: number } | null {
    // Map of rule names to their weights (should match validator implementations)
    const ruleWeights: Record<string, number> = {
      'Previous Refund Check': 25,
      'Kit Requirements Check': 20,
      'Coach Calls Check': 15,
      'Delivery Timeframes Check': 15,
      'Ticket Timing Check': 10,
      'Kit Validation Check': 10,
      'Treatment Duration Check': 5,
    };

    return ruleWeights[ruleName] ? { weight: ruleWeights[ruleName] } : null;
  }

  private getRequiredKitCount(treatmentPeriodMonths: number): number {
    switch (treatmentPeriodMonths) {
      case 5:
        return 5;
      case 8:
        return 8;
      case 12:
        return 12;
      default:
        return 5;
    }
  }

  private getDeliveryTimeframe(treatmentPeriodMonths: number): number {
    switch (treatmentPeriodMonths) {
      case 5:
        return 6;
      case 8:
        return 9;
      case 12:
        return 13;
      default:
        return 6;
    }
  }

  /**
   * Reset the builder for reuse
   */
  reset(): IEligibilityAssessmentBuilder {
    this.userId = '';
    this.context = undefined;
    this.ruleResults = [];
    this.overallScore = 0;
    this.category = TicketCategory.B;
    this.eligibilityLevel = EligibilityLevel.INELIGIBLE;
    this.ineligibilityReasons = [];
    this.recommendations = [];
    return this;
  }
}

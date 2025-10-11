import { Injectable } from '@nestjs/common';
import { BaseEligibilityRule } from './base.validator';
import {
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
  OrderEligibilityData,
} from '../interfaces/eligibility.interfaces';

/**
 * Validates that user has purchased the required number of kits based on treatment period
 * Business Rules:
 * - 5-month treatment: 5 delivered kits required
 * - 8-month treatment: 8 delivered kits required
 * - 12-month treatment: 12 delivered kits required
 */
@Injectable()
export class KitRequirementsRule extends BaseEligibilityRule {
  readonly ruleName = 'Kit Requirements Check';
  readonly ruleDescription =
    'User must have purchased all recommended kits for their treatment period';
  readonly ruleType = EligibilityRuleType.KIT_REQUIREMENTS;
  readonly priority = 2;
  readonly weight = 20;
  readonly isCritical = true;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, orders, currentDate } = context;

    const requiredKitCount = this.getRequiredKitCount(
      user.treatmentPeriodMonths,
    );

    // Filter delivered orders only
    const deliveredOrders =
      orders?.filter(
        (order) => order.status === 'DELIVERED' && order.deliveredAt,
      ) || [];

    console.log(`🔍 [KitValidator] Total orders: ${orders?.length || 0}`);
    console.log(
      `🔍 [KitValidator] Delivered orders after filter: ${deliveredOrders.length}`,
    );
    console.log(
      `🔍 [KitValidator] Delivered orders:`,
      deliveredOrders.map((o) => ({
        id: o.id,
        status: o.status,
        deliveredAt: o.deliveredAt,
        isValidKit: o.isValidKit,
        productCount: o.productCount,
      })),
    );

    // Filter valid kits (orders with >3 products)
    const validKits = deliveredOrders.filter((order) => order.isValidKit);

    console.log(
      `🔍 [KitValidator] Valid kits after isValidKit filter: ${validKits.length}`,
    );

    const deliveredKitCount = validKits.length;

    // Calculate completion percentage
    const completionPercentage = (deliveredKitCount / requiredKitCount) * 100;

    // Analyze kit delivery pattern
    const kitAnalysis = this.analyzeKitDeliveryPattern(
      validKits,
      user.treatmentStartDate,
      currentDate,
    );

    const details = {
      treatmentPeriodMonths: user.treatmentPeriodMonths,
      requiredKitCount,
      deliveredKitCount,
      validKitCount: validKits.length,
      totalOrderCount: orders?.length || 0,
      completionPercentage,
      kitDeficit: Math.max(0, requiredKitCount - deliveredKitCount),
      ...kitAnalysis,
      validKitDetails: validKits.map((order) => ({
        orderNumber: order.orderNumber,
        orderDate: order.orderDate,
        deliveredAt: order.deliveredAt,
        productCount: order.productCount,
        amount: order.totalAmount,
      })),
    };

    // Check if user has sufficient kits
    if (deliveredKitCount >= requiredKitCount) {
      return this.createPassedResult(
        `User has delivered ${deliveredKitCount}/${requiredKitCount} required kits for ${user.treatmentPeriodMonths}-month treatment`,
        details,
      );
    }

    // Calculate score based on completion percentage and delivery pattern
    let score = completionPercentage * 0.7; // Base score from completion

    // Bonus points for consistent delivery pattern
    if (kitAnalysis.hasConsistentPattern) {
      score += 15;
    }

    // Bonus for recent progress
    if (kitAnalysis.recentDeliveries > 0) {
      score += 10;
    }

    score = Math.min(95, Math.max(0, score)); // Cap at 95 for incomplete kits

    // Determine failure message based on deficit severity
    let message: string;
    const deficit = requiredKitCount - deliveredKitCount;

    if (deficit === 1) {
      message = `User is missing 1 kit for ${user.treatmentPeriodMonths}-month treatment (${deliveredKitCount}/${requiredKitCount} delivered)`;
    } else if (deficit <= 3) {
      message = `User is missing ${deficit} kits for ${user.treatmentPeriodMonths}-month treatment (${deliveredKitCount}/${requiredKitCount} delivered)`;
    } else {
      message = `User has significant kit deficit: ${deficit} missing kits for ${user.treatmentPeriodMonths}-month treatment (${deliveredKitCount}/${requiredKitCount} delivered)`;
    }

    return this.createFailedResult(message, score, details);
  }

  /**
   * Analyze the pattern of kit deliveries for insights
   */
  private analyzeKitDeliveryPattern(
    validKits: OrderEligibilityData[],
    treatmentStartDate: Date,
    currentDate: Date,
  ) {
    if (!validKits.length) {
      return {
        averageDaysBetweenKits: 0,
        hasConsistentPattern: false,
        recentDeliveries: 0,
        longestGap: 0,
        shortestGap: 0,
        deliveryTrend: 'NO_DELIVERIES',
      };
    }

    // Sort by delivery date
    const sortedKits = validKits
      .filter((kit) => kit.deliveredAt)
      .sort((a, b) => a.deliveredAt!.getTime() - b.deliveredAt!.getTime());

    if (sortedKits.length < 2) {
      const recentDeliveries = sortedKits.filter((kit) =>
        this.isWithinDays(kit.deliveredAt!, currentDate, 30),
      ).length;

      return {
        averageDaysBetweenKits: 0,
        hasConsistentPattern: false,
        recentDeliveries,
        longestGap: 0,
        shortestGap: 0,
        deliveryTrend: 'INSUFFICIENT_DATA',
      };
    }

    // Calculate gaps between deliveries
    const gaps: number[] = [];
    for (let i = 1; i < sortedKits.length; i++) {
      const gap = this.calculateDaysBetween(
        sortedKits[i - 1].deliveredAt!,
        sortedKits[i].deliveredAt!,
      );
      gaps.push(gap);
    }

    const averageDaysBetweenKits =
      gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const longestGap = Math.max(...gaps);
    const shortestGap = Math.min(...gaps);

    // Check for consistency (gaps within reasonable range)
    const standardDeviation = Math.sqrt(
      gaps.reduce(
        (sum, gap) => sum + Math.pow(gap - averageDaysBetweenKits, 2),
        0,
      ) / gaps.length,
    );
    const hasConsistentPattern = standardDeviation < 15; // Within 15 days variance

    // Count recent deliveries (last 30 days)
    const recentDeliveries = sortedKits.filter((kit) =>
      this.isWithinDays(kit.deliveredAt!, currentDate, 30),
    ).length;

    // Determine delivery trend
    let deliveryTrend = 'STABLE';
    if (sortedKits.length >= 3) {
      const recentGaps = gaps.slice(-2); // Last 2 gaps
      const earlierGaps = gaps.slice(0, -2);

      if (earlierGaps.length > 0) {
        const recentAvg =
          recentGaps.reduce((sum, gap) => sum + gap, 0) / recentGaps.length;
        const earlierAvg =
          earlierGaps.reduce((sum, gap) => sum + gap, 0) / earlierGaps.length;

        if (recentAvg < earlierAvg * 0.8) {
          deliveryTrend = 'ACCELERATING';
        } else if (recentAvg > earlierAvg * 1.2) {
          deliveryTrend = 'SLOWING';
        }
      }
    }

    return {
      averageDaysBetweenKits: Math.round(averageDaysBetweenKits),
      hasConsistentPattern,
      recentDeliveries,
      longestGap,
      shortestGap,
      deliveryTrend,
    };
  }

  protected canValidate(context: EligibilityContext): boolean {
    return (
      super.canValidate(context) &&
      context.user !== undefined &&
      Array.isArray(context.orders)
    );
  }
}

import { Injectable } from '@nestjs/common';
import { BaseEligibilityRule } from './base.validator';
import {
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

/**
 * Validates delivery timeframes for kits based on treatment period
 */
@Injectable()
export class DeliveryTimeframesRule extends BaseEligibilityRule {
  readonly ruleName = 'Delivery Timeframes Check';
  readonly ruleDescription =
    'Kits must be delivered within specified timeframes';
  readonly ruleType = EligibilityRuleType.DELIVERY_TIMEFRAMES;
  readonly priority = 4;
  readonly weight = 15;
  readonly isCritical = false;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, orders, currentDate } = context;

    const deliveryTimeframeMonths = this.getDeliveryTimeframe(
      user.treatmentPeriodMonths,
    );
    const timeframeEndDate = new Date(user.treatmentStartDate);
    timeframeEndDate.setMonth(
      timeframeEndDate.getMonth() + deliveryTimeframeMonths,
    );

    const validKits =
      orders?.filter(
        (order) =>
          order.status === 'DELIVERED' && order.isValidKit && order.deliveredAt,
      ) || [];

    const kitsWithinTimeframe = validKits.filter(
      (order) => order.deliveredAt! <= timeframeEndDate,
    );

    const requiredKitCount = this.getRequiredKitCount(
      user.treatmentPeriodMonths,
    );
    const isWithinTimeframe = kitsWithinTimeframe.length >= requiredKitCount;
    const daysRemaining = this.calculateDaysBetween(
      currentDate,
      timeframeEndDate,
    );
    const isTimeframeExpired = currentDate > timeframeEndDate;

    const details = {
      treatmentPeriodMonths: user.treatmentPeriodMonths,
      deliveryTimeframeMonths,
      timeframeStartDate: user.treatmentStartDate,
      timeframeEndDate,
      daysRemaining: isTimeframeExpired ? 0 : daysRemaining,
      isTimeframeExpired,
      requiredKitCount,
      kitsWithinTimeframe: kitsWithinTimeframe.length,
      totalValidKits: validKits.length,
    };

    if (isWithinTimeframe || !isTimeframeExpired) {
      const score = isWithinTimeframe
        ? 100
        : Math.max(50, 100 - (daysRemaining / 30) * 10);
      return this.createPassedResult(
        isWithinTimeframe
          ? `All required kits delivered within ${deliveryTimeframeMonths}-month timeframe`
          : `Within timeframe: ${daysRemaining} days remaining`,
        details,
      );
    }

    const score = Math.max(20, 100 - (Math.abs(daysRemaining) / 30) * 15);
    return this.createFailedResult(
      `Delivery timeframe expired ${Math.abs(daysRemaining)} days ago`,
      score,
      details,
    );
  }
}

/**
 * Validates ticket timing - must be raised within 30 days of placing final kit order
 */
@Injectable()
export class TicketTimingRule extends BaseEligibilityRule {
  readonly ruleName = 'Ticket Timing Check';
  readonly ruleDescription =
    'Ticket must be raised within 30 days of placing final kit order';
  readonly ruleType = EligibilityRuleType.TICKET_TIMING;
  readonly priority = 5;
  readonly weight = 10;
  readonly isCritical = false;

  private readonly MAX_DAYS_AFTER_LAST_ORDER = 30;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, orders, currentDate } = context;

    const requiredKitCount = this.getRequiredKitCount(
      user.treatmentPeriodMonths,
    );

    const validKits =
      orders
        ?.filter((order) => order.status === 'DELIVERED' && order.isValidKit)
        .sort((a, b) => b.orderDate.getTime() - a.orderDate.getTime()) || [];

    // Check if user has reached their final kit
    const hasRequiredKits = validKits.length >= requiredKitCount;

    if (!hasRequiredKits) {
      return this.createPassedResult(
        'User has not yet completed all required kit orders',
        {
          hasRequiredKits: false,
          currentKitCount: validKits.length,
          requiredKitCount,
          timing: 'PREMATURE',
        },
      );
    }

    const finalKitOrder = validKits[0]; // Most recent valid kit
    const daysSinceLastOrder = this.calculateDaysBetween(
      finalKitOrder.orderDate,
      currentDate,
    );
    const isWithinTimeWindow =
      daysSinceLastOrder <= this.MAX_DAYS_AFTER_LAST_ORDER;

    const details = {
      finalKitOrderDate: finalKitOrder.orderDate,
      daysSinceLastOrder,
      maxAllowedDays: this.MAX_DAYS_AFTER_LAST_ORDER,
      isWithinTimeWindow,
      finalKitOrderNumber: finalKitOrder.orderNumber,
      remainingDays: Math.max(
        0,
        this.MAX_DAYS_AFTER_LAST_ORDER - daysSinceLastOrder,
      ),
    };

    if (isWithinTimeWindow) {
      return this.createPassedResult(
        `Ticket raised ${daysSinceLastOrder} days after final kit order (within ${this.MAX_DAYS_AFTER_LAST_ORDER} day limit)`,
        details,
      );
    }

    const score = Math.max(
      10,
      100 - ((daysSinceLastOrder - this.MAX_DAYS_AFTER_LAST_ORDER) / 10) * 20,
    );
    return this.createFailedResult(
      `Ticket raised ${daysSinceLastOrder} days after final kit order (exceeds ${this.MAX_DAYS_AFTER_LAST_ORDER} day limit)`,
      score,
      details,
    );
  }
}

/**
 * Validates that orders contain >3 products to count as valid kits
 */
@Injectable()
export class KitValidationRule extends BaseEligibilityRule {
  readonly ruleName = 'Kit Validation Check';
  readonly ruleDescription =
    'Orders must contain >3 products to count as valid kits';
  readonly ruleType = EligibilityRuleType.KIT_VALIDATION;
  readonly priority = 6;
  readonly weight = 10;
  readonly isCritical = false;

  private readonly MINIMUM_PRODUCTS_PER_KIT = 3;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, orders } = context;

    const deliveredOrders =
      orders?.filter((order) => order.status === 'DELIVERED') || [];

    const validKits = deliveredOrders.filter((order) => order.isValidKit);
    const invalidKits = deliveredOrders.filter((order) => !order.isValidKit);

    const validationStats = deliveredOrders.map((order) => ({
      orderNumber: order.orderNumber,
      productCount: order.productCount,
      isValid: order.isValidKit,
      validationStatus:
        order.productCount > this.MINIMUM_PRODUCTS_PER_KIT
          ? 'VALID'
          : 'INVALID',
      deficit: Math.max(0, this.MINIMUM_PRODUCTS_PER_KIT - order.productCount),
    }));

    const details = {
      totalDeliveredOrders: deliveredOrders.length,
      validKitCount: validKits.length,
      invalidKitCount: invalidKits.length,
      validationRate:
        deliveredOrders.length > 0
          ? (validKits.length / deliveredOrders.length) * 100
          : 0,
      minimumProductsRequired: this.MINIMUM_PRODUCTS_PER_KIT,
      validationStats,
    };

    if (invalidKits.length === 0) {
      return this.createPassedResult(
        `All ${deliveredOrders.length} delivered orders contain sufficient products (>${this.MINIMUM_PRODUCTS_PER_KIT} products each)`,
        details,
      );
    }

    const score =
      (validKits.length / Math.max(1, deliveredOrders.length)) * 100;
    return this.createFailedResult(
      `${invalidKits.length} of ${deliveredOrders.length} delivered orders have insufficient products`,
      score,
      details,
    );
  }
}

/**
 * Validates treatment duration to ensure user has been on treatment long enough
 */
@Injectable()
export class TreatmentDurationRule extends BaseEligibilityRule {
  readonly ruleName = 'Treatment Duration Check';
  readonly ruleDescription =
    'User must have been on treatment for sufficient duration';
  readonly ruleType = EligibilityRuleType.TREATMENT_DURATION;
  readonly priority = 7;
  readonly weight = 5;
  readonly isCritical = false;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, currentDate } = context;

    const treatmentDays = this.calculateDaysBetween(
      new Date(user.treatmentStartDate),
      currentDate,
    );
    const treatmentMonths = treatmentDays / 30;
    const minimumTreatmentMonths = Math.min(3, user.treatmentPeriodMonths - 1); // At least 3 months or 1 less than prescribed
    const minimumTreatmentDays = minimumTreatmentMonths * 30;

    const hasMinimumDuration = treatmentDays >= minimumTreatmentDays;
    const completionPercentage =
      (treatmentMonths / user.treatmentPeriodMonths) * 100;

    const details = {
      treatmentStartDate: user.treatmentStartDate,
      currentDate,
      treatmentDays,
      treatmentMonths: Math.round(treatmentMonths * 10) / 10,
      prescribedTreatmentMonths: user.treatmentPeriodMonths,
      minimumRequiredMonths: minimumTreatmentMonths,
      hasMinimumDuration,
      completionPercentage: Math.round(completionPercentage),
      remainingTreatmentDays: Math.max(0, minimumTreatmentDays - treatmentDays),
    };

    if (hasMinimumDuration) {
      return this.createPassedResult(
        `User has been on treatment for ${Math.round(treatmentMonths)} months (minimum ${minimumTreatmentMonths} months required)`,
        details,
      );
    }

    const score = (treatmentDays / minimumTreatmentDays) * 100;
    const remainingDays = minimumTreatmentDays - treatmentDays;

    return this.createFailedResult(
      `User needs ${remainingDays} more days of treatment to meet minimum duration requirement`,
      score,
      details,
    );
  }
}

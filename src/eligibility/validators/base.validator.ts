import { Injectable } from '@nestjs/common';
import {
  IEligibilityRule,
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

/**
 * Abstract base class for eligibility rules
 * Implements the Template Method pattern with Strategy pattern
 */
@Injectable()
export abstract class BaseEligibilityRule implements IEligibilityRule {
  abstract readonly ruleName: string;
  abstract readonly ruleDescription: string;
  abstract readonly ruleType: EligibilityRuleType;
  abstract readonly priority: number;
  abstract readonly weight: number;
  abstract readonly isCritical: boolean;

  /**
   * Template method that defines the validation algorithm
   */
  async validate(context: EligibilityContext): Promise<EligibilityRuleResult> {
    try {
      // Pre-validation checks
      if (!this.canValidate(context)) {
        return this.createSkippedResult(
          'Validation skipped due to missing data',
        );
      }

      // Perform the actual validation
      const result = await this.performValidation(context);

      // Post-validation processing
      return this.processResult(result, context);
    } catch (error) {
      return this.createErrorResult(error.message);
    }
  }

  /**
   * Check if validation can be performed with the given context
   */
  protected canValidate(context: EligibilityContext): boolean {
    return (
      !!context &&
      !!context.user &&
      context.currentDate instanceof Date &&
      !isNaN(context.currentDate.getTime())
    );
  }

  /**
   * Abstract method for specific rule validation logic
   */
  protected abstract performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult>;

  /**
   * Process and enhance the validation result
   */
  protected processResult(
    result: EligibilityRuleResult,
    context: EligibilityContext,
  ): EligibilityRuleResult {
    return {
      ...result,
      ruleName: this.ruleName,
      criticalFailure: this.isCritical && !result.passed,
    };
  }

  /**
   * Create a result for successful validation
   */
  protected createPassedResult(
    message: string,
    details?: Record<string, any>,
  ): EligibilityRuleResult {
    return {
      ruleName: this.ruleName,
      passed: true,
      score: 100,
      message,
      details,
      criticalFailure: false,
    };
  }

  /**
   * Create a result for failed validation
   */
  protected createFailedResult(
    message: string,
    score: number = 0,
    details?: Record<string, any>,
  ): EligibilityRuleResult {
    return {
      ruleName: this.ruleName,
      passed: false,
      score,
      message,
      details,
      criticalFailure: this.isCritical,
    };
  }

  /**
   * Create a result for skipped validation
   */
  protected createSkippedResult(message: string): EligibilityRuleResult {
    return {
      ruleName: this.ruleName,
      passed: false,
      score: 0,
      message,
      details: { skipped: true },
      criticalFailure: false,
    };
  }

  /**
   * Create a result for validation errors
   */
  protected createErrorResult(message: string): EligibilityRuleResult {
    return {
      ruleName: this.ruleName,
      passed: false,
      score: 0,
      message: `Validation error: ${message}`,
      details: { error: true },
      criticalFailure: true,
    };
  }

  /**
   * Calculate days between two dates
   */
  protected calculateDaysBetween(startDate: Date, endDate: Date): number {
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  /**
   * Check if date is within a specified number of days from another date
   */
  protected isWithinDays(
    fromDate: Date,
    toDate: Date,
    maxDays: number,
  ): boolean {
    const days = this.calculateDaysBetween(fromDate, toDate);
    return days <= maxDays;
  }

  /**
   * Get required kit count based on treatment period
   */
  protected getRequiredKitCount(treatmentPeriodMonths: number): number {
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

  /**
   * Get delivery timeframe in months based on treatment period
   */
  protected getDeliveryTimeframe(treatmentPeriodMonths: number): number {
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
}

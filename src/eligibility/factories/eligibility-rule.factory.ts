import { Injectable } from '@nestjs/common';
import {
  IEligibilityRule,
  IEligibilityRuleFactory,
  EligibilityRuleType,
  EligibilityRuleMetadata,
} from '../interfaces/eligibility.interfaces';
import { PreviousRefundRule } from '../validators/previous-refund.validator';
import { KitRequirementsRule } from '../validators/kit-requirements.validator';
import { CoachCallsRule } from '../validators/coach-calls.validator';
import {
  DeliveryTimeframesRule,
  TicketTimingRule,
  KitValidationRule,
  TreatmentDurationRule,
} from '../validators/additional.validators';

/**
 * Factory Pattern implementation for creating eligibility rules
 * Centralizes rule creation and management
 */
@Injectable()
export class EligibilityRuleFactory implements IEligibilityRuleFactory {
  private readonly ruleRegistry = new Map<
    EligibilityRuleType,
    () => IEligibilityRule
  >();

  constructor(
    private readonly previousRefundRule: PreviousRefundRule,
    private readonly kitRequirementsRule: KitRequirementsRule,
    private readonly coachCallsRule: CoachCallsRule,
    private readonly deliveryTimeframesRule: DeliveryTimeframesRule,
    private readonly ticketTimingRule: TicketTimingRule,
    private readonly kitValidationRule: KitValidationRule,
    private readonly treatmentDurationRule: TreatmentDurationRule,
  ) {
    this.initializeRuleRegistry();
  }

  /**
   * Initialize the rule registry with rule creators
   */
  private initializeRuleRegistry(): void {
    this.ruleRegistry.set(
      EligibilityRuleType.PREVIOUS_REFUND,
      () => this.previousRefundRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.KIT_REQUIREMENTS,
      () => this.kitRequirementsRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.COACH_CALLS,
      () => this.coachCallsRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.DELIVERY_TIMEFRAMES,
      () => this.deliveryTimeframesRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.TICKET_TIMING,
      () => this.ticketTimingRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.KIT_VALIDATION,
      () => this.kitValidationRule,
    );
    this.ruleRegistry.set(
      EligibilityRuleType.TREATMENT_DURATION,
      () => this.treatmentDurationRule,
    );
  }

  /**
   * Create a specific eligibility rule by type
   */
  createRule(ruleType: EligibilityRuleType): IEligibilityRule {
    const creator = this.ruleRegistry.get(ruleType);
    if (!creator) {
      throw new Error(`Unknown eligibility rule type: ${ruleType}`);
    }
    return creator();
  }

  /**
   * Create all eligibility rules
   */
  createAllRules(): IEligibilityRule[] {
    return Array.from(this.ruleRegistry.keys()).map((ruleType) =>
      this.createRule(ruleType),
    );
  }

  /**
   * Get critical rules that must pass for eligibility
   */
  getCriticalRules(): IEligibilityRule[] {
    return this.createAllRules().filter((rule) => (rule as any).isCritical);
  }

  /**
   * Get rules by priority order
   */
  getRulesByPriority(): IEligibilityRule[] {
    return this.createAllRules().sort((a, b) => a.priority - b.priority);
  }

  /**
   * Get metadata for all rules
   */
  getRuleMetadata(): EligibilityRuleMetadata[] {
    return this.createAllRules().map((rule) => {
      const ruleInstance = rule as any;
      return {
        ruleType: ruleInstance.ruleType,
        name: ruleInstance.ruleName,
        description: ruleInstance.ruleDescription,
        weight: ruleInstance.weight,
        isCritical: ruleInstance.isCritical,
        parameters: this.getRuleParameters(ruleInstance.ruleType),
      };
    });
  }

  /**
   * Get rule-specific parameters and configuration
   */
  private getRuleParameters(
    ruleType: EligibilityRuleType,
  ): Record<string, any> {
    switch (ruleType) {
      case EligibilityRuleType.PREVIOUS_REFUND:
        return {
          rejectWindow: 45, // days
          checkBothUserFlagAndTickets: true,
        };
      case EligibilityRuleType.KIT_REQUIREMENTS:
        return {
          5: { required: 5, timeframe: 6 },
          8: { required: 8, timeframe: 9 },
          12: { required: 12, timeframe: 13 },
        };
      case EligibilityRuleType.COACH_CALLS:
        return {
          minimumCalls: 3,
          mustBeCompleted: true,
        };
      case EligibilityRuleType.DELIVERY_TIMEFRAMES:
        return {
          5: { months: 6 },
          8: { months: 9 },
          12: { months: 13 },
        };
      case EligibilityRuleType.TICKET_TIMING:
        return {
          maxDaysAfterLastOrder: 30,
        };
      case EligibilityRuleType.KIT_VALIDATION:
        return {
          minimumProductsPerKit: 3,
        };
      case EligibilityRuleType.TREATMENT_DURATION:
        return {
          minimumTreatmentMonths: 3,
        };
      default:
        return {};
    }
  }

  /**
   * Check if a rule type exists
   */
  hasRule(ruleType: EligibilityRuleType): boolean {
    return this.ruleRegistry.has(ruleType);
  }

  /**
   * Get available rule types
   */
  getAvailableRuleTypes(): EligibilityRuleType[] {
    return Array.from(this.ruleRegistry.keys());
  }
}

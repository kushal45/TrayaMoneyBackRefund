import { Injectable } from '@nestjs/common';
import { BaseEligibilityRule } from './base.validator';
import {
  CoachCallData,
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

/**
 * Validates that user has had at least 3 connected calls with Hair Coach during treatment
 */
@Injectable()
export class CoachCallsRule extends BaseEligibilityRule {
  readonly ruleName = 'Coach Calls Check';
  readonly ruleDescription =
    'User must have at least 3 connected calls with Hair Coach during treatment';
  readonly ruleType = EligibilityRuleType.COACH_CALLS;
  readonly priority = 3;
  readonly weight = 15;
  readonly isCritical = true;

  private readonly MINIMUM_CALLS = 3;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, coachCalls, currentDate } = context;

    // Filter completed calls only
    const completedCalls =
      coachCalls?.filter((call) => call.status === 'COMPLETED') || [];

    const callCount = completedCalls.length;
    const userReportedCalls = user.totalCoachCalls;

    // Analyze call pattern
    const callAnalysis = this.analyzeCoachCallPattern(
      completedCalls,
      new Date(user.treatmentStartDate),
      currentDate,
    );

    const details = {
      actualCallCount: callCount,
      userReportedCallCount: userReportedCalls,
      minimumRequired: this.MINIMUM_CALLS,
      callDeficit: Math.max(0, this.MINIMUM_CALLS - callCount),
      ...callAnalysis,
      callDetails: completedCalls.map((call) => ({
        callDate: call.callDate,
        duration: call.duration,
        coachName: call.coachName,
        daysSinceCall: this.calculateDaysBetween(call.callDate, currentDate),
      })),
    };

    if (callCount >= this.MINIMUM_CALLS) {
      return this.createPassedResult(
        `User has ${callCount} completed coach calls (minimum ${this.MINIMUM_CALLS} required)`,
        details,
      );
    }

    // Calculate score based on existing calls
    const score = (callCount / this.MINIMUM_CALLS) * 100 * 0.8; // Max 80% for insufficient calls

    const deficit = this.MINIMUM_CALLS - callCount;
    const message = `User has only ${callCount} completed coach calls, needs ${deficit} more to meet minimum requirement`;

    return this.createFailedResult(message, score, details);
  }

  private analyzeCoachCallPattern(
    calls: CoachCallData[],
    treatmentStartDate: Date,
    currentDate: Date,
  ) {
    if (!calls.length) {
      return {
        averageCallDuration: 0,
        totalCallTime: 0,
        recentCalls: 0,
        callFrequency: 'NO_CALLS',
        hasRecentActivity: false,
      };
    }

    const totalCallTime = calls.reduce((sum, call) => sum + call.duration, 0);
    const averageCallDuration = totalCallTime / calls.length;

    const recentCalls = calls.filter((call) =>
      this.isWithinDays(call.callDate, currentDate, 30),
    ).length;

    const hasRecentActivity = recentCalls > 0;

    // Determine call frequency
    const treatmentDays = this.calculateDaysBetween(
      treatmentStartDate,
      currentDate,
    );
    const callFrequency =
      treatmentDays > 0 ? calls.length / (treatmentDays / 30) : 0;

    let frequencyCategory = 'LOW';
    if (callFrequency >= 1.5) frequencyCategory = 'HIGH';
    else if (callFrequency >= 1.0) frequencyCategory = 'MODERATE';

    return {
      averageCallDuration: Math.round(averageCallDuration),
      totalCallTime,
      recentCalls,
      callFrequency: frequencyCategory,
      hasRecentActivity,
      callsPerMonth: Math.round(callFrequency * 10) / 10,
    };
  }

  protected canValidate(context: EligibilityContext): boolean {
    return super.canValidate(context) && context.user !== undefined;
  }
}

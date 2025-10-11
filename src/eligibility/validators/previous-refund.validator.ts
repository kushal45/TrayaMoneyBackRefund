import { Injectable } from '@nestjs/common';
import { BaseEligibilityRule } from './base.validator';
import {
  EligibilityContext,
  EligibilityRuleResult,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

/**
 * Validates that user has not received a previous money-back refund
 * This is a critical rule - failure means immediate disqualification
 */
@Injectable()
export class PreviousRefundRule extends BaseEligibilityRule {
  readonly ruleName = 'Previous Refund Check';
  readonly ruleDescription =
    'User must not have received a previous money-back refund';
  readonly ruleType = EligibilityRuleType.PREVIOUS_REFUND;
  readonly priority = 1; // Highest priority
  readonly weight = 25; // High weight for critical rule
  readonly isCritical = true;

  protected async performValidation(
    context: EligibilityContext,
  ): Promise<EligibilityRuleResult> {
    const { user, previousTickets, currentDate } = context;
    // Check user's refund flag
    if (user.hasPreviousRefund) {
      const details = {
        hasPreviousRefund: true,
        lastRefundDate: user.lastRefundDate,
        totalRefundReceived: user.totalRefundReceived,
        daysSinceLastRefund: user.lastRefundDate
          ? this.calculateDaysBetween(
              !(user.lastRefundDate instanceof Date)
                ? new Date(user.lastRefundDate)
                : user.lastRefundDate,
              currentDate,
            )
          : null,
      };

      return this.createFailedResult(
        `User has already received a refund of ₹${user.totalRefundReceived} on ${user.lastRefundDate instanceof Date ? user.lastRefundDate.toDateString() : user.lastRefundDate}`,
        0,
        details,
      );
    }

    // Check previous tickets for any approved refunds
    const refundTickets =
      previousTickets?.filter(
        (ticket) =>
          ticket.status === 'RESOLVED' &&
          ticket.approvedRefundAmount &&
          ticket.approvedRefundAmount > 0,
      ) || [];

    if (refundTickets.length > 0) {
      const totalPreviousRefunds = refundTickets.reduce(
        (sum, ticket) => sum + (ticket.approvedRefundAmount || 0),
        0,
      );

      const details = {
        previousRefundTickets: refundTickets.length,
        totalPreviousRefunds,
        lastRefundTicket: refundTickets[refundTickets.length - 1],
        refundHistory: refundTickets.map((ticket) => ({
          ticketId: ticket.ticketId,
          amount: ticket.approvedRefundAmount,
          resolvedAt: ticket.resolvedAt,
        })),
      };

      return this.createFailedResult(
        `User has ${refundTickets.length} previous refund(s) totaling ₹${totalPreviousRefunds}`,
        0,
        details,
      );
    }

    // Check for any recent rejected refund requests (within 45 days)
    const recentRejectedTickets =
      previousTickets?.filter((ticket) => {
        if (ticket.status !== 'REJECTED' || !ticket.resolvedAt) return false;
        return this.isWithinDays(ticket.resolvedAt, currentDate, 45);
      }) || [];

    if (recentRejectedTickets.length > 0) {
      const lastRejectedTicket =
        recentRejectedTickets[recentRejectedTickets.length - 1];
      const daysSinceRejection = this.calculateDaysBetween(
        lastRejectedTicket.resolvedAt!,
        currentDate,
      );

      const details = {
        recentRejectedTickets: recentRejectedTickets.length,
        lastRejectedTicket,
        daysSinceLastRejection: daysSinceRejection,
        canRetryAfter: new Date(
          lastRejectedTicket.resolvedAt!.getTime() + 45 * 24 * 60 * 60 * 1000,
        ),
      };

      // Partial score based on how long ago the rejection was
      const score = Math.min(75, (daysSinceRejection / 45) * 100);

      return this.createFailedResult(
        `User had a refund request rejected ${daysSinceRejection} days ago. Can retry after 45 days.`,
        score,
        details,
      );
    }

    // User passes the previous refund check
    const details = {
      hasPreviousRefund: false,
      previousRefundTickets: 0,
      totalRefundReceived: 0,
      recentRejections: 0,
      eligibleForFirstRefund: true,
    };

    return this.createPassedResult(
      'User is eligible for their first money-back refund',
      details,
    );
  }

  /**
   * Enhanced validation check for previous refund rule
   */
  protected canValidate(context: EligibilityContext): boolean {
    return super.canValidate(context) && context.user !== undefined;
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  IWorkflowErrorRecovery,
  WorkflowError,
  WorkflowContext,
  WorkflowState,
  WorkflowEvent,
  RecoveryStrategy,
  TicketCategory,
} from '../interfaces/workflow.interfaces';

/**
 * Abstract Recovery Strategy following Strategy Pattern
 */
export abstract class BaseRecoveryStrategy {
  protected logger = new Logger(this.constructor.name);

  abstract canRecover(error: WorkflowError, context: WorkflowContext): boolean;
  abstract getRecoveryAction(
    error: WorkflowError,
    context: WorkflowContext,
  ): string;
  abstract recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext>;
  abstract getStrategyName(): string;
  abstract getMaxRetries(): number;
}

/**
 * Retry Recovery Strategy - Simple retry mechanism
 */
@Injectable()
export class RetryRecoveryStrategy extends BaseRecoveryStrategy {
  getStrategyName(): string {
    return 'RetryRecoveryStrategy';
  }

  getMaxRetries(): number {
    return 3;
  }

  canRecover(error: WorkflowError, context: WorkflowContext): boolean {
    return error.canRetry && error.retryCount < this.getMaxRetries();
  }

  getRecoveryAction(error: WorkflowError, context: WorkflowContext): string {
    return `Retry attempt ${error.retryCount + 1}/${this.getMaxRetries()}`;
  }

  async recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(`Attempting recovery via retry for error: ${error.error}`);

    // Update retry count
    const updatedError: WorkflowError = {
      ...error,
      retryCount: error.retryCount + 1,
      recoveryAttempts: (error.recoveryAttempts || 0) + 1,
    };

    // Update error in context
    const errorIndex = context.errors.findIndex(
      (e) => e.timestamp.getTime() === error.timestamp.getTime(),
    );

    if (errorIndex !== -1) {
      context.errors[errorIndex] = updatedError;
    }

    // Add recovery metadata
    return {
      ...context,
      metadata: {
        ...context.metadata,
        lastRecoveryStrategy: this.getStrategyName(),
        lastRecoveryTime: new Date(),
        recoveryAttempt: updatedError.retryCount,
      },
      updatedAt: new Date(),
    };
  }
}

/**
 * Fallback Recovery Strategy - Switch to alternative workflow path
 */
@Injectable()
export class FallbackRecoveryStrategy extends BaseRecoveryStrategy {
  getStrategyName(): string {
    return 'FallbackRecoveryStrategy';
  }

  getMaxRetries(): number {
    return 1; // Fallback is tried once
  }

  canRecover(error: WorkflowError, context: WorkflowContext): boolean {
    // Can fallback from doctor assignment to complaints
    return (
      error.state === WorkflowState.DOCTOR_ASSIGNMENT ||
      error.state === WorkflowState.DOCTOR_CONSULTATION
    );
  }

  getRecoveryAction(error: WorkflowError, context: WorkflowContext): string {
    return 'Switch to complaints workflow path';
  }

  async recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(`Attempting fallback recovery for error: ${error.error}`);

    let fallbackState: WorkflowState;
    let fallbackCategory = context.category;

    // Determine fallback path
    if (error.state === WorkflowState.DOCTOR_ASSIGNMENT) {
      fallbackState = WorkflowState.COMPLAINTS_ASSIGNMENT;
      fallbackCategory = TicketCategory.B; // Switch to Category B
    } else if (error.state === WorkflowState.DOCTOR_CONSULTATION) {
      fallbackState = WorkflowState.COMPLAINTS_REVIEW;
      fallbackCategory = TicketCategory.B;
    } else {
      throw new Error(`No fallback available for state: ${error.state}`);
    }

    return {
      ...context,
      currentState: fallbackState,
      category: fallbackCategory,
      metadata: {
        ...context.metadata,
        lastRecoveryStrategy: this.getStrategyName(),
        lastRecoveryTime: new Date(),
        fallbackReason: error.error,
        originalCategory: context.category,
      },
      updatedAt: new Date(),
    };
  }
}

/**
 * Escalation Recovery Strategy - Escalate to manual intervention
 */
@Injectable()
export class EscalationRecoveryStrategy extends BaseRecoveryStrategy {
  constructor(private readonly eventEmitter: EventEmitter2) {
    super();
  }

  getStrategyName(): string {
    return 'EscalationRecoveryStrategy';
  }

  getMaxRetries(): number {
    return 1;
  }

  canRecover(error: WorkflowError, context: WorkflowContext): boolean {
    // Can always escalate as last resort
    return true;
  }

  getRecoveryAction(error: WorkflowError, context: WorkflowContext): string {
    return 'Escalate to manual intervention';
  }

  async recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.warn(
      `Escalating ticket ${context.ticketId} due to error: ${error.error}`,
    );

    // Emit escalation event
    this.eventEmitter.emit('workflow.escalated', {
      context,
      error,
      escalationReason: 'Automatic escalation due to recovery failure',
    });

    return {
      ...context,
      currentState: WorkflowState.ESCALATED,
      metadata: {
        ...context.metadata,
        lastRecoveryStrategy: this.getStrategyName(),
        lastRecoveryTime: new Date(),
        escalationReason: error.error,
        requiresManualIntervention: true,
      },
      updatedAt: new Date(),
    };
  }
}

/**
 * Reset Recovery Strategy - Reset workflow to previous stable state
 */
@Injectable()
export class ResetRecoveryStrategy extends BaseRecoveryStrategy {
  getStrategyName(): string {
    return 'ResetRecoveryStrategy';
  }

  getMaxRetries(): number {
    return 1;
  }

  canRecover(error: WorkflowError, context: WorkflowContext): boolean {
    // Can reset if we have a stable previous state
    return this.getStableState(error.state) !== null;
  }

  getRecoveryAction(error: WorkflowError, context: WorkflowContext): string {
    const stableState = this.getStableState(error.state);
    return `Reset to previous stable state: ${stableState}`;
  }

  async recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    const stableState = this.getStableState(error.state);

    if (!stableState) {
      throw new Error('No stable state available for reset');
    }

    this.logger.log(`Resetting workflow from ${error.state} to ${stableState}`);

    return {
      ...context,
      currentState: stableState,
      metadata: {
        ...context.metadata,
        lastRecoveryStrategy: this.getStrategyName(),
        lastRecoveryTime: new Date(),
        resetFrom: error.state,
        resetReason: error.error,
      },
      updatedAt: new Date(),
    };
  }

  private getStableState(currentState: WorkflowState): WorkflowState | null {
    // Define stable states that can be reset to
    const stableStateMap: Record<WorkflowState, WorkflowState | null> = {
      [WorkflowState.INITIAL]: null,
      [WorkflowState.ELIGIBILITY_CHECK]: WorkflowState.INITIAL,
      [WorkflowState.CATEGORY_ASSIGNMENT]: WorkflowState.ELIGIBILITY_CHECK,
      [WorkflowState.DOCTOR_ASSIGNMENT]: WorkflowState.CATEGORY_ASSIGNMENT,
      [WorkflowState.COMPLAINTS_ASSIGNMENT]: WorkflowState.CATEGORY_ASSIGNMENT,
      [WorkflowState.DOCTOR_CONSULTATION]: WorkflowState.DOCTOR_ASSIGNMENT,
      [WorkflowState.COMPLAINTS_REVIEW]: WorkflowState.COMPLAINTS_ASSIGNMENT,
      [WorkflowState.FINANCE_PROCESSING]: null, // Don't reset from finance
      [WorkflowState.COMMUNICATION_PENDING]: null,
      [WorkflowState.COMPLETED]: null,
      [WorkflowState.FAILED]: WorkflowState.INITIAL,
      [WorkflowState.ESCALATED]: null,
    };

    return stableStateMap[currentState] || null;
  }
}

/**
 * Composite Recovery Strategy - Combines multiple strategies
 */
@Injectable()
export class CompositeRecoveryStrategy extends BaseRecoveryStrategy {
  private strategies: BaseRecoveryStrategy[];

  constructor(
    private readonly retryStrategy: RetryRecoveryStrategy,
    private readonly fallbackStrategy: FallbackRecoveryStrategy,
    private readonly resetStrategy: ResetRecoveryStrategy,
    private readonly escalationStrategy: EscalationRecoveryStrategy,
  ) {
    super();
    this.strategies = [
      this.retryStrategy,
      this.fallbackStrategy,
      this.resetStrategy,
      this.escalationStrategy, // Always try escalation last
    ];
  }

  getStrategyName(): string {
    return 'CompositeRecoveryStrategy';
  }

  getMaxRetries(): number {
    return Math.max(...this.strategies.map((s) => s.getMaxRetries()));
  }

  canRecover(error: WorkflowError, context: WorkflowContext): boolean {
    return this.strategies.some((strategy) =>
      strategy.canRecover(error, context),
    );
  }

  getRecoveryAction(error: WorkflowError, context: WorkflowContext): string {
    const availableStrategy = this.strategies.find((strategy) =>
      strategy.canRecover(error, context),
    );

    return (
      availableStrategy?.getRecoveryAction(error, context) ||
      'No recovery action available'
    );
  }

  async recover(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(`Attempting composite recovery for error: ${error.error}`);

    for (const strategy of this.strategies) {
      if (strategy.canRecover(error, context)) {
        try {
          this.logger.log(
            `Trying recovery strategy: ${strategy.getStrategyName()}`,
          );
          return await strategy.recover(error, context);
        } catch (strategyError) {
          this.logger.warn(
            `Recovery strategy ${strategy.getStrategyName()} failed: ${strategyError.message}`,
          );
          // Continue to next strategy
        }
      }
    }

    throw new Error('All recovery strategies failed');
  }
}

/**
 * Main Error Recovery Service
 */
@Injectable()
export class WorkflowErrorRecoveryService implements IWorkflowErrorRecovery {
  private readonly logger = new Logger(WorkflowErrorRecoveryService.name);
  private recoveryHistory: Map<string, WorkflowError[]> = new Map();

  constructor(
    private readonly compositeStrategy: CompositeRecoveryStrategy,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async attemptRecovery(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(
      `Attempting recovery for ticket ${context.ticketId}, error: ${error.error}`,
    );

    try {
      // Check if recovery is possible
      if (!this.compositeStrategy.canRecover(error, context)) {
        this.logger.error(`No recovery possible for error: ${error.error}`);
        throw new Error('No recovery strategy available');
      }

      // Track recovery attempt
      this.trackRecoveryAttempt(context.ticketId, error);

      // Get recovery action
      const recoveryAction = this.compositeStrategy.getRecoveryAction(
        error,
        context,
      );
      this.logger.log(`Recovery action: ${recoveryAction}`);

      // Attempt recovery
      const recoveredContext = await this.compositeStrategy.recover(
        error,
        context,
      );

      // Emit recovery success event
      this.eventEmitter.emit('workflow.recovery.success', {
        ticketId: context.ticketId,
        error,
        recoveryAction,
        recoveredContext,
      });

      this.logger.log(`Successfully recovered ticket ${context.ticketId}`);
      return recoveredContext;
    } catch (recoveryError) {
      this.logger.error(
        `Recovery failed for ticket ${context.ticketId}: ${recoveryError.message}`,
      );

      // Emit recovery failure event
      this.eventEmitter.emit('workflow.recovery.failed', {
        ticketId: context.ticketId,
        originalError: error,
        recoveryError: recoveryError.message,
      });

      // Update error with recovery failure info
      const failedError: WorkflowError = {
        ...error,
        recoveryAttempts: (error.recoveryAttempts || 0) + 1,
        recoveryFailed: true,
        recoveryFailureReason: recoveryError.message,
      };

      throw new Error(`Recovery failed: ${recoveryError.message}`);
    }
  }

  async getRecoveryStrategy(
    error: WorkflowError,
    context: WorkflowContext,
  ): Promise<RecoveryStrategy> {
    const canRecover = this.compositeStrategy.canRecover(error, context);
    const action = canRecover
      ? this.compositeStrategy.getRecoveryAction(error, context)
      : 'No recovery available';
    const maxRetries = this.compositeStrategy.getMaxRetries();

    return {
      canRecover,
      action,
      maxRetries,
      currentRetries: error.retryCount,
      estimatedRecoveryTime: this.estimateRecoveryTime(error, context),
    };
  }

  async getRecoveryHistory(ticketId: string): Promise<WorkflowError[]> {
    return this.recoveryHistory.get(ticketId) || [];
  }

  async getRecoveryMetrics(): Promise<Record<string, any>> {
    let totalRecoveryAttempts = 0;
    let successfulRecoveries = 0;
    let failedRecoveries = 0;
    const errorTypeDistribution: Record<string, number> = {};

    // Calculate metrics from recovery history
    for (const [ticketId, errors] of this.recoveryHistory.entries()) {
      for (const error of errors) {
        totalRecoveryAttempts += error.recoveryAttempts || 0;

        if (error.recoveryFailed) {
          failedRecoveries++;
        } else {
          successfulRecoveries++;
        }

        // Count error types
        const errorType = this.categorizeError(error.error);
        errorTypeDistribution[errorType] =
          (errorTypeDistribution[errorType] || 0) + 1;
      }
    }

    return {
      totalRecoveryAttempts,
      successfulRecoveries,
      failedRecoveries,
      successRate:
        totalRecoveryAttempts > 0
          ? successfulRecoveries / totalRecoveryAttempts
          : 0,
      errorTypeDistribution,
      totalTicketsWithErrors: this.recoveryHistory.size,
    };
  }

  private trackRecoveryAttempt(ticketId: string, error: WorkflowError): void {
    const history = this.recoveryHistory.get(ticketId) || [];
    history.push(error);
    this.recoveryHistory.set(ticketId, history);
  }

  private estimateRecoveryTime(
    error: WorkflowError,
    context: WorkflowContext,
  ): number {
    // Estimate recovery time in minutes based on error type and state
    const baseTime = 5; // 5 minutes base time
    const stateMultiplier = this.getStateComplexityMultiplier(error.state);
    const retryMultiplier = 1 + error.retryCount * 0.5; // Increase time with retries

    return baseTime * stateMultiplier * retryMultiplier;
  }

  private getStateComplexityMultiplier(state: WorkflowState): number {
    const complexityMap: Record<WorkflowState, number> = {
      [WorkflowState.INITIAL]: 1,
      [WorkflowState.ELIGIBILITY_CHECK]: 1.2,
      [WorkflowState.CATEGORY_ASSIGNMENT]: 1.1,
      [WorkflowState.DOCTOR_ASSIGNMENT]: 1.5,
      [WorkflowState.COMPLAINTS_ASSIGNMENT]: 1.3,
      [WorkflowState.DOCTOR_CONSULTATION]: 2.0,
      [WorkflowState.COMPLAINTS_REVIEW]: 1.8,
      [WorkflowState.FINANCE_PROCESSING]: 2.5,
      [WorkflowState.COMMUNICATION_PENDING]: 1.2,
      [WorkflowState.COMPLETED]: 1,
      [WorkflowState.FAILED]: 1.5,
      [WorkflowState.ESCALATED]: 3.0,
    };

    return complexityMap[state] || 1.5;
  }

  private categorizeError(errorMessage: string): string {
    const errorMessage_lower = errorMessage.toLowerCase();

    if (
      errorMessage_lower.includes('timeout') ||
      errorMessage_lower.includes('connection')
    ) {
      return 'Network';
    } else if (
      errorMessage_lower.includes('validation') ||
      errorMessage_lower.includes('invalid')
    ) {
      return 'Validation';
    } else if (
      errorMessage_lower.includes('doctor') ||
      errorMessage_lower.includes('assignment')
    ) {
      return 'Assignment';
    } else if (
      errorMessage_lower.includes('finance') ||
      errorMessage_lower.includes('refund')
    ) {
      return 'Finance';
    } else if (
      errorMessage_lower.includes('communication') ||
      errorMessage_lower.includes('whatsapp')
    ) {
      return 'Communication';
    } else {
      return 'Unknown';
    }
  }
}

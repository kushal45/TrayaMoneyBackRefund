import { Injectable, Logger } from '@nestjs/common';
import {
  IWorkflowStateMachine,
  WorkflowState,
  WorkflowEvent,
  WorkflowContext,
  WorkflowError,
  TicketCategory,
} from '../interfaces/workflow.interfaces';

/**
 * Abstract State class following State Pattern
 */
abstract class BaseWorkflowState {
  protected logger = new Logger(this.constructor.name);

  abstract canTransition(event: WorkflowEvent): boolean;
  abstract getNextState(event: WorkflowEvent): WorkflowState | null;
  abstract onEnter(context: WorkflowContext): Promise<WorkflowContext>;
  abstract onExit(context: WorkflowContext): Promise<WorkflowContext>;
  abstract getAvailableTransitions(): WorkflowEvent[];
  abstract getStateName(): WorkflowState;

  protected addError(
    context: WorkflowContext,
    event: WorkflowEvent,
    error: string,
    canRetry: boolean = true,
  ): WorkflowContext {
    const workflowError: WorkflowError = {
      timestamp: new Date(),
      state: context.currentState,
      event,
      error,
      retryCount: 0,
      canRetry,
    };

    return {
      ...context,
      errors: [...context.errors, workflowError],
      updatedAt: new Date(),
    };
  }
}

/**
 * Initial State - Starting point of the workflow
 */
class InitialState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.INITIAL;
  }

  canTransition(event: WorkflowEvent): boolean {
    return event === WorkflowEvent.START_REFUND_REQUEST;
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.START_REFUND_REQUEST:
        return WorkflowState.ELIGIBILITY_CHECK;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Workflow initiated for ticket: ${context.ticketId}`);
    return {
      ...context,
      metadata: { ...context.metadata, workflowStartedAt: new Date() },
    };
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [WorkflowEvent.START_REFUND_REQUEST];
  }
}

/**
 * Eligibility Check State
 */
class EligibilityCheckState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.ELIGIBILITY_CHECK;
  }

  canTransition(event: WorkflowEvent): boolean {
    return (
      event === WorkflowEvent.ELIGIBILITY_CHECKED ||
      event === WorkflowEvent.ERROR_OCCURRED
    );
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.ELIGIBILITY_CHECKED:
        return WorkflowState.CATEGORY_ASSIGNMENT;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Starting eligibility check for ticket: ${context.ticketId}`,
    );
    return {
      ...context,
      metadata: { ...context.metadata, eligibilityCheckStartedAt: new Date() },
    };
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [WorkflowEvent.ELIGIBILITY_CHECKED, WorkflowEvent.ERROR_OCCURRED];
  }
}

/**
 * Category Assignment State
 */
class CategoryAssignmentState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.CATEGORY_ASSIGNMENT;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.CATEGORY_ASSIGNED,
      WorkflowEvent.ERROR_OCCURRED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.CATEGORY_ASSIGNED:
        return WorkflowState.DOCTOR_ASSIGNMENT; // Will be determined by context.category
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Assigning category for ticket: ${context.ticketId}`);
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [WorkflowEvent.CATEGORY_ASSIGNED, WorkflowEvent.ERROR_OCCURRED];
  }
}

/**
 * Doctor Assignment State (Category A)
 */
class DoctorAssignmentState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.DOCTOR_ASSIGNMENT;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.DOCTOR_ASSIGNED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.ESCALATION_REQUIRED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.DOCTOR_ASSIGNED:
        return WorkflowState.DOCTOR_CONSULTATION;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      case WorkflowEvent.ESCALATION_REQUIRED:
        return WorkflowState.ESCALATED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Assigning to doctor for ticket: ${context.ticketId}`);
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.DOCTOR_ASSIGNED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.ESCALATION_REQUIRED,
    ];
  }
}

/**
 * Complaints Assignment State (Category B)
 */
class ComplaintsAssignmentState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.COMPLAINTS_ASSIGNMENT;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.COMPLAINTS_ASSIGNED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.ESCALATION_REQUIRED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.COMPLAINTS_ASSIGNED:
        return WorkflowState.COMPLAINTS_REVIEW;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      case WorkflowEvent.ESCALATION_REQUIRED:
        return WorkflowState.ESCALATED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Assigning to complaints team for ticket: ${context.ticketId}`,
    );
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.COMPLAINTS_ASSIGNED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.ESCALATION_REQUIRED,
    ];
  }
}

/**
 * Doctor Consultation State
 */
class DoctorConsultationState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.DOCTOR_CONSULTATION;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.DOCTOR_CONSULTATION_STARTED,
      WorkflowEvent.DOCTOR_CONSULTATION_COMPLETED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.COMMUNICATION_SENT,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.DOCTOR_CONSULTATION_STARTED:
        return WorkflowState.COMMUNICATION_PENDING;
      case WorkflowEvent.DOCTOR_CONSULTATION_COMPLETED:
        return WorkflowState.FINANCE_PROCESSING;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      case WorkflowEvent.COMMUNICATION_SENT:
        return WorkflowState.DOCTOR_CONSULTATION;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Doctor consultation phase for ticket: ${context.ticketId}`,
    );
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.DOCTOR_CONSULTATION_STARTED,
      WorkflowEvent.DOCTOR_CONSULTATION_COMPLETED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.COMMUNICATION_SENT,
    ];
  }
}

/**
 * Complaints Review State
 */
class ComplaintsReviewState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.COMPLAINTS_REVIEW;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.COMPLAINTS_REVIEW_STARTED,
      WorkflowEvent.COMPLAINTS_REVIEW_COMPLETED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.COMMUNICATION_SENT,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.COMPLAINTS_REVIEW_STARTED:
        return WorkflowState.COMMUNICATION_PENDING;
      case WorkflowEvent.COMPLAINTS_REVIEW_COMPLETED:
        return WorkflowState.FINANCE_PROCESSING;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      case WorkflowEvent.COMMUNICATION_SENT:
        return WorkflowState.COMPLAINTS_REVIEW;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Complaints review phase for ticket: ${context.ticketId}`);
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.COMPLAINTS_REVIEW_STARTED,
      WorkflowEvent.COMPLAINTS_REVIEW_COMPLETED,
      WorkflowEvent.ERROR_OCCURRED,
      WorkflowEvent.COMMUNICATION_SENT,
    ];
  }
}

/**
 * Finance Processing State
 */
class FinanceProcessingState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.FINANCE_PROCESSING;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.FINANCE_APPROVED,
      WorkflowEvent.REFUND_PROCESSED,
      WorkflowEvent.ERROR_OCCURRED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.FINANCE_APPROVED:
        return WorkflowState.FINANCE_PROCESSING;
      case WorkflowEvent.REFUND_PROCESSED:
        return WorkflowState.COMPLETED;
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Finance processing for ticket: ${context.ticketId}`);
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.FINANCE_APPROVED,
      WorkflowEvent.REFUND_PROCESSED,
      WorkflowEvent.ERROR_OCCURRED,
    ];
  }
}

/**
 * Communication Pending State
 */
class CommunicationPendingState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.COMMUNICATION_PENDING;
  }

  canTransition(event: WorkflowEvent): boolean {
    return [
      WorkflowEvent.COMMUNICATION_SENT,
      WorkflowEvent.ERROR_OCCURRED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.COMMUNICATION_SENT:
        // Return to previous state based on context
        return null; // Will be determined by the state machine
      case WorkflowEvent.ERROR_OCCURRED:
        return WorkflowState.FAILED;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Communication pending for ticket: ${context.ticketId}`);
    return context;
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [WorkflowEvent.COMMUNICATION_SENT, WorkflowEvent.ERROR_OCCURRED];
  }
}

/**
 * Completed State - Terminal state for successful workflows
 */
class CompletedState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.COMPLETED;
  }

  canTransition(event: WorkflowEvent): boolean {
    return false; // Terminal state
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    return null; // Terminal state
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Workflow completed for ticket: ${context.ticketId}`);
    return {
      ...context,
      metadata: { ...context.metadata, workflowCompletedAt: new Date() },
    };
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [];
  }
}

/**
 * Failed State - Terminal state for failed workflows
 */
class FailedState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.FAILED;
  }

  canTransition(event: WorkflowEvent): boolean {
    // Allow retry from failed state
    return event === WorkflowEvent.START_REFUND_REQUEST;
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.START_REFUND_REQUEST:
        return WorkflowState.ELIGIBILITY_CHECK;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.error(`Workflow failed for ticket: ${context.ticketId}`);
    return {
      ...context,
      metadata: { ...context.metadata, workflowFailedAt: new Date() },
    };
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [WorkflowEvent.START_REFUND_REQUEST];
  }
}

/**
 * Escalated State - For workflows requiring manual intervention
 */
class EscalatedState extends BaseWorkflowState {
  getStateName(): WorkflowState {
    return WorkflowState.ESCALATED;
  }

  canTransition(event: WorkflowEvent): boolean {
    // Allow manual intervention to restart workflow
    return [
      WorkflowEvent.START_REFUND_REQUEST,
      WorkflowEvent.DOCTOR_ASSIGNED,
      WorkflowEvent.COMPLAINTS_ASSIGNED,
    ].includes(event);
  }

  getNextState(event: WorkflowEvent): WorkflowState | null {
    switch (event) {
      case WorkflowEvent.START_REFUND_REQUEST:
        return WorkflowState.ELIGIBILITY_CHECK;
      case WorkflowEvent.DOCTOR_ASSIGNED:
        return WorkflowState.DOCTOR_CONSULTATION;
      case WorkflowEvent.COMPLAINTS_ASSIGNED:
        return WorkflowState.COMPLAINTS_REVIEW;
      default:
        return null;
    }
  }

  async onEnter(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.warn(`Workflow escalated for ticket: ${context.ticketId}`);
    return {
      ...context,
      metadata: { ...context.metadata, workflowEscalatedAt: new Date() },
    };
  }

  async onExit(context: WorkflowContext): Promise<WorkflowContext> {
    return context;
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return [
      WorkflowEvent.START_REFUND_REQUEST,
      WorkflowEvent.DOCTOR_ASSIGNED,
      WorkflowEvent.COMPLAINTS_ASSIGNED,
    ];
  }
}

/**
 * Main State Machine Implementation
 */
@Injectable()
export class WorkflowStateMachine implements IWorkflowStateMachine {
  private readonly logger = new Logger(WorkflowStateMachine.name);
  private states: Map<WorkflowState, BaseWorkflowState>;
  private currentState: BaseWorkflowState;

  constructor() {
    this.initializeStates();
    this.currentState = this.states.get(WorkflowState.INITIAL)!;
  }

  private initializeStates(): void {
    this.states = new Map([
      [WorkflowState.INITIAL, new InitialState()],
      [WorkflowState.ELIGIBILITY_CHECK, new EligibilityCheckState()],
      [WorkflowState.CATEGORY_ASSIGNMENT, new CategoryAssignmentState()],
      [WorkflowState.DOCTOR_ASSIGNMENT, new DoctorAssignmentState()],
      [WorkflowState.COMPLAINTS_ASSIGNMENT, new ComplaintsAssignmentState()],
      [WorkflowState.DOCTOR_CONSULTATION, new DoctorConsultationState()],
      [WorkflowState.COMPLAINTS_REVIEW, new ComplaintsReviewState()],
      [WorkflowState.FINANCE_PROCESSING, new FinanceProcessingState()],
      [WorkflowState.COMMUNICATION_PENDING, new CommunicationPendingState()],
      [WorkflowState.COMPLETED, new CompletedState()],
      [WorkflowState.FAILED, new FailedState()],
      [WorkflowState.ESCALATED, new EscalatedState()],
    ]);
  }

  getCurrentState(): WorkflowState {
    return this.currentState.getStateName();
  }

  canTransition(event: WorkflowEvent): boolean {
    return this.currentState.canTransition(event);
  }

  async transition(
    event: WorkflowEvent,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(
      `Attempting transition from ${context.currentState} with event ${event}`,
    );

    // Set current state based on context
    const contextState = this.states.get(context.currentState);
    if (contextState) {
      this.currentState = contextState;
    }

    if (!this.canTransition(event)) {
      const errorMessage = `Invalid transition from ${context.currentState} with event ${event}`;
      this.logger.error(errorMessage);

      return {
        ...context,
        errors: [
          ...context.errors,
          {
            timestamp: new Date(),
            state: context.currentState,
            event,
            error: errorMessage,
            retryCount: 0,
            canRetry: false,
          },
        ],
        updatedAt: new Date(),
      };
    }

    let nextState = this.currentState.getNextState(event);

    // Handle special logic for category-based routing
    if (
      context.currentState === WorkflowState.CATEGORY_ASSIGNMENT &&
      event === WorkflowEvent.CATEGORY_ASSIGNED
    ) {
      nextState =
        context.category === TicketCategory.A
          ? WorkflowState.DOCTOR_ASSIGNMENT
          : WorkflowState.COMPLAINTS_ASSIGNMENT;
    }

    if (!nextState) {
      const errorMessage = `No next state defined for transition from ${context.currentState} with event ${event}`;
      this.logger.error(errorMessage);
      return context;
    }

    try {
      // Exit current state
      let updatedContext = await this.currentState.onExit(context);

      // Update state
      updatedContext = {
        ...updatedContext,
        currentState: nextState,
        updatedAt: new Date(),
      };

      // Enter new state
      const newState = this.states.get(nextState)!;
      updatedContext = await newState.onEnter(updatedContext);
      this.currentState = newState;

      this.logger.log(
        `Successfully transitioned to ${nextState} for ticket ${context.ticketId}`,
      );
      return updatedContext;
    } catch (error) {
      const errorMessage = `Error during state transition: ${error.message}`;
      this.logger.error(errorMessage, error.stack);

      return {
        ...context,
        currentState: WorkflowState.FAILED,
        errors: [
          ...context.errors,
          {
            timestamp: new Date(),
            state: context.currentState,
            event,
            error: errorMessage,
            retryCount: 0,
            canRetry: true,
            recoveryAction:
              'Retry the transition or escalate to manual intervention',
          },
        ],
        updatedAt: new Date(),
      };
    }
  }

  getAvailableTransitions(): WorkflowEvent[] {
    return this.currentState.getAvailableTransitions();
  }
}

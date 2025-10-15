import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Ticket } from '../../tickets/entities/ticket.entity';
import { DoctorService } from '../../doctor/doctor.service';
import { ComplaintsService } from '../../complaints/complaints.service';
import { FinanceService } from '../../finance/finance.service';
import { EligibilityService } from '../../eligibility/eligibility.service';
import { CommunicationsService } from '../../communications/communications.service';
import { WorkflowStateMachine } from '../state-machine/workflow-state-machine';
import {
  IWorkflowOrchestrator,
  WorkflowContext,
  WorkflowState,
  WorkflowEvent,
  IWorkflowCommand,
} from '../interfaces/workflow.interfaces';
import { TicketCategory, AssignedTo, TicketStatus, TicketSource } from '../../common/enums';
import { metadata } from 'reflect-metadata/no-conflict';

/**
 * Abstract Command class following Command Pattern
 */
export abstract class WorkflowCommand implements IWorkflowCommand {
  protected logger = new Logger(this.constructor.name);

  abstract execute(context: WorkflowContext): Promise<WorkflowContext>;
  abstract canExecute(context: WorkflowContext): boolean;
  abstract getCommandName(): string;

  protected addExecutionMetadata(
    context: WorkflowContext,
    commandName: string,
  ): WorkflowContext {
    return {
      ...context,
      metadata: {
        ...context.metadata,
        lastExecutedCommand: commandName,
        lastExecutionTime: new Date(),
      },
    };
  }
}

/**
 * Start Workflow Command
 */
@Injectable()
export class StartWorkflowCommand extends WorkflowCommand {
  constructor(private readonly eligibilityService: EligibilityService) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return context.currentState === WorkflowState.INITIAL;
  }

  getCommandName(): string {
    return 'StartWorkflowCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Starting workflow for ticket: ${context.ticketId}`);

    try {
      // Trigger eligibility check
      const eligibilityResult = await this.eligibilityService.checkEligibility(
        context.userId,
      );

      return this.addExecutionMetadata(
        {
          ...context,
          metadata: {
            ...context.metadata,
            eligibilityResult,
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in StartWorkflowCommand: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Category Assignment Command
 */
@Injectable()
export class CategoryAssignmentCommand extends WorkflowCommand {
  constructor(private readonly eligibilityService: EligibilityService) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return context.currentState === WorkflowState.CATEGORY_ASSIGNMENT;
  }

  getCommandName(): string {
    return 'CategoryAssignmentCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Assigning category for ticket: ${context.ticketId}`);

    try {
      // Determine category based on eligibility result and ticket details
      const category = await this.determineCategory(context);

      return this.addExecutionMetadata(
        {
          ...context,
          category,
          metadata: {
            ...context.metadata,
            categoryAssignedAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in CategoryAssignmentCommand: ${error.message}`);
      throw error;
    }
  }

  private async determineCategory(
    context: WorkflowContext,
  ): Promise<TicketCategory> {
    // Business logic to determine category
    // This is a simplified implementation
    const eligibilityResult = context.metadata?.eligibilityResult;

    if (eligibilityResult?.requiresDoctorConsultation) {
      return TicketCategory.A;
    } else {
      return TicketCategory.B;
    }
  }
}

/**
 * Doctor Assignment Command
 */
@Injectable()
export class DoctorAssignmentCommand extends WorkflowCommand {
  constructor(private readonly doctorService: DoctorService) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return (
      context.currentState === WorkflowState.DOCTOR_ASSIGNMENT &&
      context.category === 'A'
    );
  }

  getCommandName(): string {
    return 'DoctorAssignmentCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Assigning doctor for ticket: ${context.ticketId}`);

    try {
      // Tests expect assignTicket(ticketId, userId)
      const assignment: any = await this.doctorService.processConsultation(
        context.ticketId,
        { metadata: context.metadata },
      );

      return this.addExecutionMetadata(
        {
          ...context,
          // Tests expect assignedTo to be the returned identifier (e.g., 'doctor-123')
          assignedTo: assignment?.assignedTo ?? AssignedTo.DOCTOR,
          metadata: {
            ...context.metadata,
            doctorAssignment: assignment,
            doctorAssignedAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in DoctorAssignmentCommand: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Complaints Assignment Command
 */
@Injectable()
export class ComplaintsAssignmentCommand extends WorkflowCommand {
  constructor(private readonly complaintsService: ComplaintsService) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return (
      context.currentState === WorkflowState.COMPLAINTS_ASSIGNMENT &&
      context.category === 'B'
    );
  }

  getCommandName(): string {
    return 'ComplaintsAssignmentCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Assigning to complaints team for ticket: ${context.ticketId}`,
    );

    try {
      // Create assignment record for complaints team
      const assignment = {
        assignedTo: 'complaints-agent-' + Date.now(),
        assignedAt: new Date(),
        category: context.category,
        estimatedTAT: '24-48 hours',
        reviewType: 'ineligible_customer_review',
      };

      // For now, we'll just log the assignment since the actual assignment
      // happens during the COMPLAINTS_REVIEW state
      this.logger.log(
        `Complaints assignment created: ${JSON.stringify(assignment)}`,
      );

      return this.addExecutionMetadata(
        {
          ...context,
          assignedTo: AssignedTo.COMPLAINTS,
          metadata: {
            ...context.metadata,
            complaintsAssignment: assignment,
            complaintsAssignedAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(
        `Error in ComplaintsAssignmentCommand: ${error.message}`,
      );
      throw error;
    }
  }
}

/**
 * Doctor Consultation Command
 */
@Injectable()
export class DoctorConsultationCommand extends WorkflowCommand {
  constructor(
    private readonly doctorService: DoctorService,
    private readonly communicationsService: CommunicationsService,
  ) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return context.currentState === WorkflowState.DOCTOR_CONSULTATION;
  }

  getCommandName(): string {
    return 'DoctorConsultationCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Managing doctor consultation for ticket: ${context.ticketId}`,
    );

    try {
      // Tests expect processConsultation(ticketId, assignedTo)
      const consultation: any = await this.doctorService.processConsultation(
        context.ticketId,
        context.assignedTo,
      );

      // Tests expect sendWhatsAppMessage(userId, templateKey, payload)
      await this.communicationsService.sendWhatsAppMessage({
        ticketId: context.ticketId,
        phoneNumber: '+911234567890', // Would get from user in real scenario
        templateType: 'DOCTOR_CONSULTATION_SCHEDULED' as any,
        templateData: {
          name: 'Customer',
          ticketId: context.ticketId,
          amount: 0,
        },
      });

      return this.addExecutionMetadata(
        {
          ...context,
          metadata: {
            ...context.metadata,
            consultation,
            consultationScheduledAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in DoctorConsultationCommand: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Complaints Review Command
 */
@Injectable()
export class ComplaintsReviewCommand extends WorkflowCommand {
  constructor(
    private readonly complaintsService: ComplaintsService,
    private readonly communicationsService: CommunicationsService,
  ) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return context.currentState === WorkflowState.COMPLAINTS_REVIEW;
  }

  getCommandName(): string {
    return 'ComplaintsReviewCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(
      `Managing complaints review for ticket: ${context.ticketId}`,
    );

    try {
      // Start complaints review process
      const review = {
        id: 'review-' + Date.now(),
        estimatedCompletionTime: '24-48 hours',
      };

      // Send WhatsApp notification for review
      await this.communicationsService.sendWhatsAppMessage({
        ticketId: context.ticketId,
        phoneNumber: '+911234567890', // Would get from user in real scenario
        templateType: 'REFUND_REQUEST_RECEIVED' as any,
        templateData: {
          name: 'Customer',
          ticketId: context.ticketId,
          amount: 0,
        },
      });

      return this.addExecutionMetadata(
        {
          ...context,
          metadata: {
            ...context.metadata,
            complaintsReview: review,
            reviewStartedAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in ComplaintsReviewCommand: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Finance Processing Command
 */
@Injectable()
export class FinanceProcessingCommand extends WorkflowCommand {
  constructor(
    private readonly financeService: FinanceService,
    private readonly communicationsService: CommunicationsService,
  ) {
    super();
  }

  canExecute(context: WorkflowContext): boolean {
    return context.currentState === WorkflowState.FINANCE_PROCESSING;
  }

  getCommandName(): string {
    return 'FinanceProcessingCommand';
  }

  async execute(context: WorkflowContext): Promise<WorkflowContext> {
    this.logger.log(`Processing refund for ticket: ${context.ticketId}`);

    try {
      // Process refund with correct signature
      const refundRequest = {
        ticketId: context.ticketId,
        approvedAmount: 1000, // Would get from context in real scenario
        processingNotes: `Workflow automation - Category ${context.category} approval`,
      };
      const refundResult =
        await this.financeService.processRefund(refundRequest);

      // Send WhatsApp notification for refund processing
      await this.communicationsService.sendWhatsAppMessage({
        ticketId: context.ticketId,
        phoneNumber: '+911234567890', // Would get from user in real scenario
        templateType: 'REFUND_APPROVED' as any,
        templateData: {
          name: 'Customer',
          ticketId: context.ticketId,
          amount: refundResult.refundCalculation?.approvedAmount || 1000,
          processingTime: `${refundResult.estimatedProcessingDays || 5} business days`,
        },
      });

      return this.addExecutionMetadata(
        {
          ...context,
          metadata: {
            ...context.metadata,
            refundResult,
            refundProcessingStartedAt: new Date(),
          },
        },
        this.getCommandName(),
      );
    } catch (error) {
      this.logger.error(`Error in FinanceProcessingCommand: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Main Workflow Orchestrator
 */
@Injectable()
export class WorkflowOrchestrator implements IWorkflowOrchestrator {
  private readonly logger = new Logger(WorkflowOrchestrator.name);
  private commandMap: Map<string, WorkflowCommand> = new Map();

  constructor(
    private readonly stateMachine: WorkflowStateMachine,
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    private readonly eventEmitter: EventEmitter2,
    // Commands
    private readonly startWorkflowCommand: StartWorkflowCommand,
    private readonly categoryAssignmentCommand: CategoryAssignmentCommand,
    private readonly doctorAssignmentCommand: DoctorAssignmentCommand,
    private readonly complaintsAssignmentCommand: ComplaintsAssignmentCommand,
    private readonly doctorConsultationCommand: DoctorConsultationCommand,
    private readonly complaintsReviewCommand: ComplaintsReviewCommand,
    private readonly financeProcessingCommand: FinanceProcessingCommand,
  ) {
    this.initializeCommands();
  }

  private initializeCommands(): void {
    this.commandMap.set(WorkflowState.INITIAL, this.startWorkflowCommand);
    this.commandMap.set(
      WorkflowState.CATEGORY_ASSIGNMENT,
      this.categoryAssignmentCommand,
    );
    this.commandMap.set(
      WorkflowState.DOCTOR_ASSIGNMENT,
      this.doctorAssignmentCommand,
    );
    this.commandMap.set(
      WorkflowState.COMPLAINTS_ASSIGNMENT,
      this.complaintsAssignmentCommand,
    );
    this.commandMap.set(
      WorkflowState.DOCTOR_CONSULTATION,
      this.doctorConsultationCommand,
    );
    this.commandMap.set(
      WorkflowState.COMPLAINTS_REVIEW,
      this.complaintsReviewCommand,
    );
    this.commandMap.set(
      WorkflowState.FINANCE_PROCESSING,
      this.financeProcessingCommand,
    );
  }

  async startWorkflow(
    ticketId: string,
    userId: string,
  ): Promise<WorkflowContext> {
    this.logger.log(
      `Starting workflow for ticket: ${ticketId}, user: ${userId}`,
    );

    // Check if ticket exists, create if it doesn't
    await this.ensureTicketExists(ticketId, userId);

    // Create initial workflow context
    const context: WorkflowContext = {
      ticketId,
      userId,
      currentState: WorkflowState.INITIAL,
      errors: [],
      metadata: {
        workflowStartedAt: new Date(),
      },
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Emit workflow started event
    this.eventEmitter.emit('workflow.started', context);

    // Process the initial transition
    return this.processEvent(WorkflowEvent.START_REFUND_REQUEST, context);
  }

  async processEvent(
    event: WorkflowEvent,
    context: WorkflowContext,
  ): Promise<WorkflowContext> {
    this.logger.log(
      `Processing event: ${event} for ticket: ${context.ticketId} in state: ${context.currentState}`,
    );

    try {
      // Check if transition is valid
      if (!this.stateMachine.canTransition(event)) {
        const errorMessage = `Invalid transition: ${event} from state ${context.currentState}`;
        this.logger.error(errorMessage);

        // Emit error event
        this.eventEmitter.emit('workflow.error', {
          context,
          event,
          error: errorMessage,
        });

        // Try to recover by finding a valid alternative path
        const recoveryEvent = this.getRecoveryEvent(context, event);
        if (recoveryEvent && recoveryEvent !== event) {
          this.logger.warn(`Attempting recovery with event: ${recoveryEvent}`);
          return this.processEvent(recoveryEvent, {
            ...context,
            errors: [
              ...context.errors,
              {
                timestamp: new Date(),
                state: context.currentState,
                event,
                error: errorMessage + ' - attempting recovery',
                retryCount: 1,
                canRetry: true,
                recoveryAction: `Trying alternative event: ${recoveryEvent}`,
              },
            ],
          });
        }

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
        };
      }

      // Execute command if available for current state
      const command = this.commandMap.get(context.currentState);
      if (command && command.canExecute(context)) {
        context = await command.execute(context);
      }

      // Perform state transition
      const updatedContext = await this.stateMachine.transition(event, context);

      // Emit state changed event
      this.eventEmitter.emit('workflow.state.changed', {
        ticketId: context.ticketId,
        fromState: context.currentState,
        toState: updatedContext.currentState,
        event,
      });

      // Update ticket in database
      await this.updateTicketStatus(updatedContext);

      // Continue processing if workflow can advance automatically
      const nextEvent = this.getNextAutomaticEvent(updatedContext);
      // Guard against infinite loops: only auto-advance when the state actually changes
      if (nextEvent && updatedContext.currentState !== context.currentState) {
        this.logger.log(`Automatically processing next event: ${nextEvent}`);
        // Add delay to prevent rapid transitions and allow observability
        await new Promise((resolve) => setTimeout(resolve, 100));
        return this.processEvent(nextEvent, updatedContext);
      }

      return updatedContext;
    } catch (error) {
      this.logger.error(
        `Error processing workflow event: ${error.message}`,
        error.stack,
      );

      // Emit error event
      this.eventEmitter.emit('workflow.error', {
        context,
        event,
        error: error.message,
      });

      // Transition to failed state
      return this.stateMachine.transition(WorkflowEvent.ERROR_OCCURRED, {
        ...context,
        errors: [
          ...context.errors,
          {
            timestamp: new Date(),
            state: context.currentState,
            event,
            error: error.message,
            retryCount: 0,
            canRetry: true,
            recoveryAction:
              'Retry the event or escalate to manual intervention',
          },
        ],
      });
    }
  }

  async getCurrentWorkflowState(
    ticketId: string,
  ): Promise<WorkflowState | null> {
    try {
      const ticket = await this.ticketRepository.findOne({
        where: { id: ticketId },
      });

      return (ticket?.status as any as WorkflowState) || null;
    } catch (error) {
      this.logger.error(
        `Error getting workflow state for ticket ${ticketId}: ${error.message}`,
      );
      return null;
    }
  }

  async getWorkflowHistory(ticketId: string): Promise<WorkflowContext[]> {
    // This would typically be retrieved from a workflow history table
    // For now, return empty array as placeholder
    this.logger.log(`Getting workflow history for ticket: ${ticketId}`);
    return [];
  }

  async retryFailedWorkflow(ticketId: string): Promise<WorkflowContext> {
    this.logger.log(`Retrying failed workflow for ticket: ${ticketId}`);

    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw new Error(`Ticket ${ticketId} not found`);
    }

    // Create context from current ticket state
    const context: WorkflowContext = {
      ticketId: ticket.id,
      userId: ticket.userId,
      currentState: WorkflowState.FAILED,
      category: ticket.category,
      assignedTo: ticket.assignedTo || undefined,
      errors: [],
      metadata: {
        retryAttempt: true,
        originalFailureTime: new Date(),
      },
      communicationAttempts: 0,
      createdAt: ticket.createdAt,
      updatedAt: new Date(),
    };

    // Restart the workflow
    return this.processEvent(WorkflowEvent.START_REFUND_REQUEST, context);
  }

  private async updateTicketStatus(context: WorkflowContext): Promise<void> {
    try {
      // Map workflow states to valid ticket status values
      const ticketStatus = this.mapWorkflowStateToTicketStatus(
        context.currentState,
      );

      await this.ticketRepository.update(context.ticketId, {
        status: ticketStatus as TicketStatus,
        category: context.category,
        assignedTo: context.assignedTo,
        updatedAt: context.updatedAt,
      });

      this.logger.log(
        `Updated ticket ${context.ticketId} status to ${ticketStatus} (workflow state: ${context.currentState})`,
      );
    } catch (error) {
      this.logger.error(`Error updating ticket status: ${error.message}`);
      // Don't throw error here to avoid breaking the workflow
    }
  }

  private getNextAutomaticEvent(
    context: WorkflowContext,
  ): WorkflowEvent | null {
    // Define automatic transitions based on state and context
    switch (context.currentState) {
      case WorkflowState.ELIGIBILITY_CHECK:
        return WorkflowEvent.ELIGIBILITY_CHECKED;

      case WorkflowState.CATEGORY_ASSIGNMENT:
        return WorkflowEvent.CATEGORY_ASSIGNED;

      case WorkflowState.DOCTOR_ASSIGNMENT:
        // Check if doctor is available, otherwise might need manual intervention
        return WorkflowEvent.DOCTOR_ASSIGNED;

      case WorkflowState.COMPLAINTS_ASSIGNMENT:
        return WorkflowEvent.COMPLAINTS_ASSIGNED;

      case WorkflowState.DOCTOR_CONSULTATION:
        // Auto-start doctor consultation after assignment
        return WorkflowEvent.DOCTOR_CONSULTATION_STARTED;

      case WorkflowState.COMPLAINTS_REVIEW:
        // Auto-start complaints review after assignment
        return WorkflowEvent.COMPLAINTS_REVIEW_STARTED;

      // Manual states that require external action
      case WorkflowState.FINANCE_PROCESSING:
      case WorkflowState.COMMUNICATION_PENDING:
        return null;

      default:
        return null;
    }
  }

  /**
   * Get recovery event for failed transitions
   * @param context Current workflow context
   * @param failedEvent The event that failed to transition
   * @returns Alternative event to try, or null if no recovery possible
   */
  private getRecoveryEvent(
    context: WorkflowContext,
    failedEvent: WorkflowEvent,
  ): WorkflowEvent | null {
    // Recovery strategies based on current state and failed event
    switch (context.currentState) {
      case WorkflowState.CATEGORY_ASSIGNMENT:
        if (failedEvent === WorkflowEvent.COMPLAINTS_ASSIGNED) {
          // If Category B assignment failed, try the basic assignment event
          return WorkflowEvent.CATEGORY_ASSIGNED;
        }
        break;

      case WorkflowState.DOCTOR_ASSIGNMENT:
        if (failedEvent === WorkflowEvent.DOCTOR_ASSIGNED) {
          // If doctor assignment fails, escalate to complaints
          return WorkflowEvent.ERROR_OCCURRED;
        }
        break;

      case WorkflowState.COMPLAINTS_ASSIGNMENT:
        if (failedEvent === WorkflowEvent.COMPLAINTS_ASSIGNED) {
          // If complaints assignment fails, try error handling
          return WorkflowEvent.ERROR_OCCURRED;
        }
        break;

      default:
        // For other states, try general error recovery
        return WorkflowEvent.ERROR_OCCURRED;
    }

    return null;
  }

  /**
   * Map workflow states to valid ticket status values for database storage
   * @param workflowState Current workflow state
   * @returns Mapped ticket status
   */
  private mapWorkflowStateToTicketStatus(workflowState: WorkflowState): string {
    const statusMap: Record<WorkflowState, string> = {
      [WorkflowState.INITIAL]: 'CREATED',
      [WorkflowState.ELIGIBILITY_CHECK]: 'ELIGIBILITY_CHECK',
      [WorkflowState.CATEGORY_ASSIGNMENT]: 'CATEGORY_ASSIGNMENT',
      [WorkflowState.DOCTOR_ASSIGNMENT]: 'ASSIGNED',
      [WorkflowState.COMPLAINTS_ASSIGNMENT]: 'ASSIGNED',
      [WorkflowState.DOCTOR_CONSULTATION]: 'IN_PROGRESS',
      [WorkflowState.COMPLAINTS_REVIEW]: 'IN_PROGRESS',
      [WorkflowState.FINANCE_PROCESSING]: 'IN_PROGRESS',
      [WorkflowState.COMMUNICATION_PENDING]: 'IN_PROGRESS',
      [WorkflowState.COMPLETED]: 'RESOLVED',
      [WorkflowState.FAILED]: 'REJECTED',
      [WorkflowState.ESCALATED]: 'IN_PROGRESS',
    };

    return statusMap[workflowState] || 'IN_PROGRESS';
  }

  /**
   * Ensure ticket exists in database
   * @param ticketId Ticket ID to validate
   * @param userId User ID for validation
   */
  private async ensureTicketExists(ticketId: string, userId: string): Promise<void> {
    try {
      // Check if ticket already exists
      const existingTicket = await this.ticketRepository.findOne({
        where: { id: ticketId },
      });
      
      if (existingTicket) {
        this.logger.log(`Ticket ${ticketId} exists, proceeding with workflow`);
        return;
      }
      
      // For now, create a minimal ticket record to allow workflow to proceed
      this.logger.log(`Creating minimal ticket record for ${ticketId}`);
      
      const ticket = this.ticketRepository.create({
        id: ticketId,
        ticketId: `TKT-${Date.now()}`,
        userId,
        source: TicketSource.APP,
        reason: 'Money back guarantee refund request - initiated via workflow',
        status: TicketStatus.CREATED,
        category: TicketCategory.B, // Will be updated by eligibility check
      });
      
      await this.ticketRepository.save(ticket);
      this.logger.log(`Minimal ticket ${ticketId} created successfully`);
      
    } catch (error) {
      this.logger.error(
        `Failed to ensure ticket exists for ${ticketId}: ${error.message}`,
      );
      throw error;
    }
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import type {
  IWorkflowStatusManager,
  ICommunicationAutomation,
  WorkflowContext,
  StatusUpdate,
  CommunicationTemplate,
} from '../interfaces/workflow.interfaces';
import {
  WorkflowState,
  CommunicationTrigger,
} from '../interfaces/workflow.interfaces';
import { CommunicationsService } from '../../communications/communications.service';

/**
 * Factory for creating status updates
 */
@Injectable()
export class StatusUpdateFactory {
  private logger = new Logger(StatusUpdateFactory.name);

  createStatusUpdate(
    ticketId: string,
    fromState: WorkflowState,
    toState: WorkflowState,
    metadata?: Record<string, any>,
  ): StatusUpdate {
    return {
      ticketId,
      fromState,
      toState,
      timestamp: new Date(),
      metadata: metadata || {},
      priority: this.calculatePriority(toState),
      notificationRequired: this.shouldNotify(toState),
    };
  }

  private calculatePriority(
    state: WorkflowState,
  ): 'low' | 'medium' | 'high' | 'critical' {
    const priorityMap: Record<
      WorkflowState,
      'low' | 'medium' | 'high' | 'critical'
    > = {
      [WorkflowState.INITIAL]: 'low',
      [WorkflowState.ELIGIBILITY_CHECK]: 'medium',
      [WorkflowState.CATEGORY_ASSIGNMENT]: 'medium',
      [WorkflowState.DOCTOR_ASSIGNMENT]: 'high',
      [WorkflowState.COMPLAINTS_ASSIGNMENT]: 'high',
      [WorkflowState.DOCTOR_CONSULTATION]: 'high',
      [WorkflowState.COMPLAINTS_REVIEW]: 'high',
      [WorkflowState.FINANCE_PROCESSING]: 'critical',
      [WorkflowState.COMMUNICATION_PENDING]: 'medium',
      [WorkflowState.COMPLETED]: 'critical',
      [WorkflowState.FAILED]: 'critical',
      [WorkflowState.ESCALATED]: 'critical',
    };

    return priorityMap[state] || 'medium';
  }

  private shouldNotify(state: WorkflowState): boolean {
    const notificationStates = new Set([
      WorkflowState.DOCTOR_CONSULTATION,
      WorkflowState.COMPLAINTS_REVIEW,
      WorkflowState.FINANCE_PROCESSING,
      WorkflowState.COMPLETED,
      WorkflowState.FAILED,
      WorkflowState.ESCALATED,
    ]);

    return notificationStates.has(state);
  }
}

/**
 * Communication Template Factory
 */
@Injectable()
export class CommunicationTemplateFactory {
  private logger = new Logger(CommunicationTemplateFactory.name);

  getTemplate(
    trigger: CommunicationTrigger,
    context: WorkflowContext,
  ): CommunicationTemplate {
    const templateMap: Record<CommunicationTrigger, CommunicationTemplate> = {
      [CommunicationTrigger.WORKFLOW_STARTED]: {
        templateId: 'WORKFLOW_STARTED',
        type: 'whatsapp',
        content:
          'Your refund request has been received and is being processed.',
        variables: {
          ticketId: context.ticketId,
          expectedTime: '24-48 hours',
        },
      },
      [CommunicationTrigger.DOCTOR_ASSIGNED]: {
        templateId: 'DOCTOR_ASSIGNED',
        type: 'whatsapp',
        content: 'A doctor has been assigned to review your case.',
        variables: {
          ticketId: context.ticketId,
          doctorName:
            context.metadata?.doctorAssignment?.doctorName ||
            'Our medical team',
        },
      },
      [CommunicationTrigger.CONSULTATION_SCHEDULED]: {
        templateId: 'CONSULTATION_SCHEDULED',
        type: 'whatsapp',
        content:
          'Your consultation has been scheduled. You will receive a call shortly.',
        variables: {
          ticketId: context.ticketId,
          scheduledTime: context.metadata?.consultation?.scheduledTime,
        },
      },
      [CommunicationTrigger.CALL_REMINDER]: {
        templateId: 'CALL_REMINDER',
        type: 'whatsapp',
        content: 'Reminder: Your consultation call is scheduled in 30 minutes.',
        variables: {
          ticketId: context.ticketId,
          time: '30 minutes',
        },
      },
      [CommunicationTrigger.CALL_ATTEMPT]: {
        templateId: 'CALL_ATTEMPT',
        type: 'whatsapp',
        content:
          'We attempted to call you but were unable to connect. We will try again in 15 minutes.',
        variables: {
          ticketId: context.ticketId,
          nextAttempt: '15 minutes',
        },
      },
      [CommunicationTrigger.REFUND_PROCESSING]: {
        templateId: 'REFUND_PROCESSING',
        type: 'whatsapp',
        content:
          'Your refund is being processed. You will receive the amount within 3-5 business days.',
        variables: {
          ticketId: context.ticketId,
          amount: context.metadata?.refundResult?.amount,
          timeframe: '3-5 business days',
        },
      },
      [CommunicationTrigger.REFUND_COMPLETED]: {
        templateId: 'REFUND_COMPLETED',
        type: 'whatsapp',
        content: 'Your refund has been completed successfully.',
        variables: {
          ticketId: context.ticketId,
          amount: context.metadata?.refundResult?.amount,
        },
      },
      [CommunicationTrigger.WORKFLOW_FAILED]: {
        templateId: 'WORKFLOW_FAILED',
        type: 'whatsapp',
        content:
          'There was an issue processing your refund request. Our team will contact you shortly.',
        variables: {
          ticketId: context.ticketId,
          supportContact: 'customer support',
        },
      },
    };

    return templateMap[trigger];
  }
}

/**
 * Communication Automation Service implementing Observer Pattern
 */
@Injectable()
export class CommunicationAutomationService
  implements ICommunicationAutomation
{
  private logger = new Logger(CommunicationAutomationService.name);
  private activeReminders: Map<string, NodeJS.Timeout> = new Map();
  private callAttempts: Map<string, number> = new Map();

  constructor(
    private readonly communicationsService: CommunicationsService,
    private readonly templateFactory: CommunicationTemplateFactory,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent('workflow.started')
  async handleWorkflowStarted(context: WorkflowContext): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.WORKFLOW_STARTED,
      context,
    );
  }

  @OnEvent('workflow.state.changed')
  async handleStateChange(event: {
    ticketId: string;
    fromState: WorkflowState;
    toState: WorkflowState;
    event: string;
  }): Promise<void> {
    const { ticketId, toState } = event;

    // Handle specific state transitions
    switch (toState) {
      case WorkflowState.DOCTOR_CONSULTATION:
        await this.scheduleConsultationReminder(ticketId);
        break;
      case WorkflowState.FINANCE_PROCESSING:
        // Will be handled by finance events
        break;
      case WorkflowState.COMPLETED:
        await this.cleanupReminders(ticketId);
        break;
      case WorkflowState.FAILED:
        await this.cleanupReminders(ticketId);
        break;
    }
  }

  @OnEvent('doctor.assigned')
  async handleDoctorAssigned(data: {
    context: WorkflowContext;
  }): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.DOCTOR_ASSIGNED,
      data.context,
    );
  }

  @OnEvent('consultation.scheduled')
  async handleConsultationScheduled(data: {
    context: WorkflowContext;
  }): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.CONSULTATION_SCHEDULED,
      data.context,
    );
  }

  @OnEvent('refund.processing')
  async handleRefundProcessing(data: {
    context: WorkflowContext;
  }): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.REFUND_PROCESSING,
      data.context,
    );
  }

  @OnEvent('refund.completed')
  async handleRefundCompleted(data: {
    context: WorkflowContext;
  }): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.REFUND_COMPLETED,
      data.context,
    );
  }

  @OnEvent('workflow.error')
  async handleWorkflowError(data: {
    context: WorkflowContext;
    error: string;
  }): Promise<void> {
    await this.sendCommunication(
      CommunicationTrigger.WORKFLOW_FAILED,
      data.context,
    );
  }

  async sendCommunication(
    trigger: CommunicationTrigger,
    context: WorkflowContext,
  ): Promise<void> {
    try {
      const template = this.templateFactory.getTemplate(trigger, context);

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

      this.logger.log(
        `Sent ${trigger} communication for ticket ${context.ticketId}`,
      );

      // Emit communication sent event
      this.eventEmitter.emit('communication.sent', {
        ticketId: context.ticketId,
        trigger,
        template: template.templateId,
      });
    } catch (error) {
      this.logger.error(
        `Failed to send ${trigger} communication: ${error.message}`,
      );

      // Emit communication failed event
      this.eventEmitter.emit('communication.failed', {
        ticketId: context.ticketId,
        trigger,
        error: error.message,
      });
    }
  }

  async scheduleReminder(
    ticketId: string,
    trigger: CommunicationTrigger,
    delayMinutes: number,
    context: WorkflowContext,
  ): Promise<void> {
    const timeoutId = setTimeout(
      async () => {
        await this.sendCommunication(trigger, context);
        this.activeReminders.delete(ticketId);
      },
      delayMinutes * 60 * 1000,
    );

    // Cancel existing reminder if any
    const existingTimeout = this.activeReminders.get(ticketId);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    this.activeReminders.set(ticketId, timeoutId);
    this.logger.log(
      `Scheduled ${trigger} reminder for ticket ${ticketId} in ${delayMinutes} minutes`,
    );
  }

  async cancelReminder(ticketId: string): Promise<void> {
    const timeoutId = this.activeReminders.get(ticketId);
    if (timeoutId) {
      clearTimeout(timeoutId);
      this.activeReminders.delete(ticketId);
      this.logger.log(`Cancelled reminder for ticket ${ticketId}`);
    }
  }

  private async scheduleConsultationReminder(ticketId: string): Promise<void> {
    // This would typically fetch the full context from database
    // For now, we'll create a minimal context
    const context: WorkflowContext = {
      ticketId,
      userId: '', // Would be fetched from database
      currentState: WorkflowState.DOCTOR_CONSULTATION,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Schedule reminder 30 minutes before the consultation
    await this.scheduleReminder(
      ticketId,
      CommunicationTrigger.CALL_REMINDER,
      30,
      context,
    );
  }

  private async cleanupReminders(ticketId: string): Promise<void> {
    await this.cancelReminder(ticketId);
    this.callAttempts.delete(ticketId);
  }

  @Cron('0 */15 * * * *') // Every 15 minutes
  async handleCallAttempts(): Promise<void> {
    this.logger.log('Processing scheduled call attempts');

    // This would typically query database for pending call attempts
    // For now, this is a placeholder for the cron job structure

    for (const [ticketId, attempts] of this.callAttempts.entries()) {
      if (attempts < 3) {
        // Maximum 3 attempts
        try {
          // Create context for call attempt
          const context: WorkflowContext = {
            ticketId,
            userId: '', // Would be fetched from database
            currentState: WorkflowState.DOCTOR_CONSULTATION,
            errors: [],
            metadata: { callAttempt: attempts + 1 },
            communicationAttempts: attempts + 1,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          await this.sendCommunication(
            CommunicationTrigger.CALL_ATTEMPT,
            context,
          );
          this.callAttempts.set(ticketId, attempts + 1);
        } catch (error) {
          this.logger.error(
            `Failed to send call attempt communication: ${error.message}`,
          );
        }
      } else {
        // Maximum attempts reached, escalate
        this.eventEmitter.emit('call.attempts.exceeded', { ticketId });
        this.callAttempts.delete(ticketId);
      }
    }
  }
}

/**
 * Main Status Manager implementing IWorkflowStatusManager
 */
@Injectable()
export class WorkflowStatusManager implements IWorkflowStatusManager {
  private readonly logger = new Logger(WorkflowStatusManager.name);
  private statusHistory: Map<string, StatusUpdate[]> = new Map();

  constructor(
    private readonly statusUpdateFactory: StatusUpdateFactory,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent('workflow.state.changed')
  async updateStatus(event: {
    ticketId: string;
    fromState: WorkflowState;
    toState: WorkflowState;
    event: string;
  }): Promise<void> {
    const { ticketId, fromState, toState } = event;

    try {
      const statusUpdate = this.statusUpdateFactory.createStatusUpdate(
        ticketId,
        fromState,
        toState,
        { transitionEvent: event.event },
      );

      // Store in history
      const history = this.statusHistory.get(ticketId) || [];
      history.push(statusUpdate);
      this.statusHistory.set(ticketId, history);

      // Emit status updated event
      this.eventEmitter.emit('status.updated', statusUpdate);

      this.logger.log(
        `Status updated for ticket ${ticketId}: ${fromState} -> ${toState}`,
      );

      // Send real-time notification if required
      if (statusUpdate.notificationRequired) {
        await this.sendRealTimeNotification(statusUpdate);
      }
    } catch (error) {
      this.logger.error(
        `Failed to update status for ticket ${ticketId}: ${error.message}`,
      );
    }
  }

  async getStatusHistory(ticketId: string): Promise<StatusUpdate[]> {
    return this.statusHistory.get(ticketId) || [];
  }

  async getCurrentStatus(ticketId: string): Promise<StatusUpdate | null> {
    const history = this.statusHistory.get(ticketId);
    return history?.length ? history[history.length - 1] : null;
  }

  async getStatusMetrics(): Promise<Record<string, any>> {
    const metrics = {
      totalTickets: this.statusHistory.size,
      stateDistribution: {} as Record<WorkflowState, number>,
      averageProcessingTime: 0,
      failureRate: 0,
    };

    // Calculate metrics from status history
    let totalProcessingTime = 0;
    let completedTickets = 0;
    let failedTickets = 0;

    for (const [ticketId, history] of this.statusHistory.entries()) {
      const currentStatus = history[history.length - 1];

      // Count state distribution
      metrics.stateDistribution[currentStatus.toState] =
        (metrics.stateDistribution[currentStatus.toState] || 0) + 1;

      // Calculate processing time for completed tickets
      if (currentStatus.toState === WorkflowState.COMPLETED) {
        const startTime = history[0]?.timestamp;
        if (startTime) {
          totalProcessingTime +=
            currentStatus.timestamp.getTime() - startTime.getTime();
          completedTickets++;
        }
      }

      // Count failed tickets
      if (currentStatus.toState === WorkflowState.FAILED) {
        failedTickets++;
      }
    }

    // Calculate averages
    if (completedTickets > 0) {
      metrics.averageProcessingTime = totalProcessingTime / completedTickets;
    }

    if (metrics.totalTickets > 0) {
      metrics.failureRate = failedTickets / metrics.totalTickets;
    }

    return metrics;
  }

  private async sendRealTimeNotification(
    statusUpdate: StatusUpdate,
  ): Promise<void> {
    try {
      // This would typically integrate with a real-time notification service
      // like WebSockets, Server-Sent Events, or push notifications

      this.eventEmitter.emit('realtime.notification', {
        ticketId: statusUpdate.ticketId,
        status: statusUpdate.toState,
        priority: statusUpdate.priority,
        timestamp: statusUpdate.timestamp,
      });

      this.logger.log(
        `Sent real-time notification for ticket ${statusUpdate.ticketId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send real-time notification: ${error.message}`,
      );
    }
  }
}

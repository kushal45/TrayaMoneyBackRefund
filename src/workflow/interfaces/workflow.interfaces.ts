import { TicketStatus, TicketCategory, AssignedTo, DoctorVerdict, ComplaintsVerdict } from '../../common/enums/index';

export { TicketCategory, AssignedTo };

/**
 * Workflow State enumeration defining all possible states in the workflow
 */
export enum WorkflowState {
  INITIAL = 'INITIAL',
  ELIGIBILITY_CHECK = 'ELIGIBILITY_CHECK',
  CATEGORY_ASSIGNMENT = 'CATEGORY_ASSIGNMENT',
  DOCTOR_ASSIGNMENT = 'DOCTOR_ASSIGNMENT',
  COMPLAINTS_ASSIGNMENT = 'COMPLAINTS_ASSIGNMENT',
  DOCTOR_CONSULTATION = 'DOCTOR_CONSULTATION',
  COMPLAINTS_REVIEW = 'COMPLAINTS_REVIEW',
  FINANCE_PROCESSING = 'FINANCE_PROCESSING',
  COMMUNICATION_PENDING = 'COMMUNICATION_PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  ESCALATED = 'ESCALATED'
}

/**
 * Workflow Event types that trigger state transitions
 */
export enum WorkflowEvent {
  START_REFUND_REQUEST = 'START_REFUND_REQUEST',
  ELIGIBILITY_CHECKED = 'ELIGIBILITY_CHECKED',
  CATEGORY_ASSIGNED = 'CATEGORY_ASSIGNED',
  DOCTOR_ASSIGNED = 'DOCTOR_ASSIGNED',
  COMPLAINTS_ASSIGNED = 'COMPLAINTS_ASSIGNED',
  DOCTOR_CONSULTATION_STARTED = 'DOCTOR_CONSULTATION_STARTED',
  DOCTOR_CONSULTATION_COMPLETED = 'DOCTOR_CONSULTATION_COMPLETED',
  COMPLAINTS_REVIEW_STARTED = 'COMPLAINTS_REVIEW_STARTED',
  COMPLAINTS_REVIEW_COMPLETED = 'COMPLAINTS_REVIEW_COMPLETED',
  FINANCE_APPROVED = 'FINANCE_APPROVED',
  REFUND_PROCESSED = 'REFUND_PROCESSED',
  COMMUNICATION_SENT = 'COMMUNICATION_SENT',
  WORKFLOW_COMPLETED = 'WORKFLOW_COMPLETED',
  ERROR_OCCURRED = 'ERROR_OCCURRED',
  ESCALATION_REQUIRED = 'ESCALATION_REQUIRED'
}

/**
 * Workflow Context containing all data needed for workflow execution
 */
export interface WorkflowContext {
  ticketId: string;
  userId: string;
  currentState: WorkflowState;
  category?: TicketCategory;
  assignedTo?: AssignedTo;
  eligibilityResult?: any;
  doctorVerdict?: DoctorVerdict;
  complaintsVerdict?: ComplaintsVerdict;
  refundAmount?: number;
  communicationAttempts: number;
  lastCommunicationAt?: Date;
  errors: WorkflowError[];
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Workflow Error structure for comprehensive error tracking
 */
export interface WorkflowError {
  timestamp: Date;
  state: WorkflowState;
  event: WorkflowEvent;
  error: string;
  retryCount: number;
  canRetry: boolean;
  recoveryAction?: string;
  recoveryAttempts?: number;
  recoveryFailed?: boolean;
  recoveryFailureReason?: string;
}

/**
 * State Machine Interface following SOLID principles
 */
export interface IWorkflowStateMachine {
  getCurrentState(): WorkflowState;
  canTransition(event: WorkflowEvent): boolean;
  transition(event: WorkflowEvent, context: WorkflowContext): Promise<WorkflowContext>;
  getAvailableTransitions(): WorkflowEvent[];
}

/**
 * Workflow Step interface for Command Pattern implementation
 */
export interface IWorkflowStep {
  execute(context: WorkflowContext): Promise<WorkflowStepResult>;
  canExecute(context: WorkflowContext): boolean;
  rollback(context: WorkflowContext): Promise<void>;
  getName(): string;
}

/**
 * Result of workflow step execution
 */
export interface WorkflowStepResult {
  success: boolean;
  nextEvent?: WorkflowEvent;
  updatedContext: WorkflowContext;
  message: string;
  requiresUserAction?: boolean;
  estimatedCompletionTime?: Date;
}

/**
 * Workflow Orchestrator interface for managing the entire workflow
 */
export interface IWorkflowOrchestrator {
  startWorkflow(ticketId: string, userId: string): Promise<WorkflowContext>;
  processEvent(event: WorkflowEvent, context: WorkflowContext): Promise<WorkflowContext>;
  getCurrentWorkflowState(ticketId: string): Promise<WorkflowState | null>;
  getWorkflowHistory(ticketId: string): Promise<WorkflowContext[]>;
  retryFailedWorkflow(ticketId: string): Promise<WorkflowContext>;
}

/**
 * Communication Automation interface for Observer Pattern
 */
export interface ICommunicationAutomation {
  sendCommunication(trigger: CommunicationTrigger, context: WorkflowContext): Promise<void>;
  scheduleReminder(ticketId: string, trigger: CommunicationTrigger, delayMinutes: number, context: WorkflowContext): Promise<void>;
  cancelReminder(ticketId: string): Promise<void>;
}

/**
 * Status Management interface for tracking workflow progression
 */
export interface IStatusManager {
  updateTicketStatus(ticketId: string, status: TicketStatus): Promise<void>;
  updateWorkflowState(ticketId: string, state: WorkflowState): Promise<void>;
  getStatusHistory(ticketId: string): Promise<StatusHistoryEntry[]>;
  notifyStatusChange(ticketId: string, oldStatus: TicketStatus, newStatus: TicketStatus): Promise<void>;
}

/**
 * Status History Entry for audit trail
 */
export interface StatusHistoryEntry {
  ticketId: string;
  previousState: WorkflowState;
  newState: WorkflowState;
  previousStatus: TicketStatus;
  newStatus: TicketStatus;
  event: WorkflowEvent;
  timestamp: Date;
  triggeredBy: string;
  metadata?: Record<string, any>;
}

/**
 * Workflow Configuration for customizable behavior
 */
export interface WorkflowConfiguration {
  communicationDelayMinutes: number;
  callAttemptIntervalMinutes: number;
  maxCallAttempts: number;
  reminderIntervalMinutes: number;
  escalationTimeoutHours: number;
  retryAttempts: number;
  enableCommunicationAutomation: boolean;
  enableStatusNotifications: boolean;
}

/**
 * Workflow Metrics interface for monitoring and analytics
 */
export interface WorkflowMetrics {
  ticketId: string;
  totalProcessingTime: number;
  stateTransitions: number;
  communicationsSent: number;
  errorsOccurred: number;
  retriesExecuted: number;
  currentStage: string;
  bottlenecks: string[];
  efficiency: number;
}

/**
 * Error Recovery Strategy interface
 */
export interface IErrorRecoveryStrategy {
  canRecover(error: WorkflowError, context: WorkflowContext): boolean;
  recover(error: WorkflowError, context: WorkflowContext): Promise<WorkflowContext>;
  getRecoveryActions(error: WorkflowError): string[];
}

/**
 * Command Pattern Interface for Workflow Commands
 */
export interface IWorkflowCommand {
  execute(context: WorkflowContext): Promise<WorkflowContext>;
  canExecute(context: WorkflowContext): boolean;
  getCommandName(): string;
}

/**
 * Status Update interface for Factory Pattern
 */
export interface StatusUpdate {
  ticketId: string;
  fromState: WorkflowState;
  toState: WorkflowState;
  timestamp: Date;
  metadata: Record<string, any>;
  priority: 'low' | 'medium' | 'high' | 'critical';
  notificationRequired: boolean;
}

/**
 * Workflow Status Manager Interface
 */
export interface IWorkflowStatusManager {
  updateStatus(event: { ticketId: string; fromState: WorkflowState; toState: WorkflowState; event: string }): Promise<void>;
  getStatusHistory(ticketId: string): Promise<StatusUpdate[]>;
  getCurrentStatus(ticketId: string): Promise<StatusUpdate | null>;
  getStatusMetrics(): Promise<Record<string, any>>;
}

/**
 * Communication Trigger Enum
 */
export enum CommunicationTrigger {
  WORKFLOW_STARTED = 'WORKFLOW_STARTED',
  DOCTOR_ASSIGNED = 'DOCTOR_ASSIGNED',
  CONSULTATION_SCHEDULED = 'CONSULTATION_SCHEDULED',
  CALL_REMINDER = 'CALL_REMINDER',
  CALL_ATTEMPT = 'CALL_ATTEMPT',
  REFUND_PROCESSING = 'REFUND_PROCESSING',
  REFUND_COMPLETED = 'REFUND_COMPLETED',
  WORKFLOW_FAILED = 'WORKFLOW_FAILED'
}

/**
 * Communication Template interface
 */
export interface CommunicationTemplate {
  templateId: string;
  type: 'whatsapp' | 'email' | 'sms';
  content: string;
  variables: Record<string, any>;
}

/**
 * Error Recovery Service Interface
 */
export interface IWorkflowErrorRecovery {
  attemptRecovery(error: WorkflowError, context: WorkflowContext): Promise<WorkflowContext>;
  getRecoveryStrategy(error: WorkflowError, context: WorkflowContext): Promise<RecoveryStrategy>;
  getRecoveryHistory(ticketId: string): Promise<WorkflowError[]>;
  getRecoveryMetrics(): Promise<Record<string, any>>;
}

/**
 * Recovery Strategy result interface
 */
export interface RecoveryStrategy {
  canRecover: boolean;
  action: string;
  maxRetries: number;
  currentRetries: number;
  estimatedRecoveryTime: number;
}

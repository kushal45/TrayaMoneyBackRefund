import { CommunicationResult } from '../../communications/communications.service';

/**
 * Base consultation interface following Interface Segregation Principle
 * Defines common consultation behaviors that both Doctor and Complaints modules share
 */
export interface IConsultationService {
  /**
   * Process a consultation for a given ticket
   */
  processConsultation(
    ticketId: string,
    consultationData: any,
  ): Promise<ConsultationResult>;

  /**
   * Get consultation history for a ticket
   */
  getConsultationHistory(ticketId: string): Promise<ConsultationRecord[]>;
}

/**
 * Specialized interface for Doctor consultations
 * Extends base consultation with doctor-specific capabilities
 */
export interface IDoctorConsultationService extends IConsultationService {
  /**
   * Simulate doctor consultation with business logic
   */
  simulateConsultation(
    ticketId: string,
    doctorInput?: DoctorConsultationInput,
  ): Promise<DoctorConsultationResult>;

  /**
   * Get eligibility checklist for doctor review
   */
  getEligibilityChecklist(ticketId: string): Promise<EligibilityChecklist>;

  /**
   * Generate AI-like summary of ticket for doctor
   */
  generateTicketSummary(ticketId: string): Promise<TicketSummary>;

  /**
   * Validate doctor verdict with business rules
   */
  validateVerdict(
    ticketId: string,
    verdict: DoctorVerdict,
  ): Promise<ValidationResult>;
}

/**
 * Specialized interface for Complaints team consultations
 * Extends base consultation with complaints-specific capabilities
 */
export interface IComplaintsConsultationService extends IConsultationService {
  /**
   * Review ineligible ticket with human judgment
   */
  reviewTicket(
    ticketId: string,
    reviewInput: ComplaintsReviewInput,
  ): Promise<ComplaintsReviewResult>;

  /**
   * Escalate ticket to higher authority
   */
  escalateTicket(
    ticketId: string,
    escalationReason: EscalationReason,
  ): Promise<EscalationResult>;

  /**
   * Handle special cases (legal threats, VIP customers, etc.)
   */
  handleSpecialCase(
    ticketId: string,
    caseType: SpecialCaseType,
  ): Promise<SpecialCaseResult>;
}

/**
 * Communication integration interface
 * Separates communication concerns from consultation logic
 */
export interface IConsultationCommunicationService {
  /**
   * Send consultation notifications
   */
  sendConsultationNotifications(
    ticketId: string,
    notificationType: NotificationType,
    data: any,
  ): Promise<CommunicationResult[]>;

  /**
   * Send call attempt notifications
   */
  sendCallAttemptNotifications(
    ticketId: string,
    attemptNumber: number,
  ): Promise<CommunicationResult>;

  /**
   * Send slot reminder notifications
   */
  sendSlotReminderNotifications(
    ticketId: string,
    slotTime: Date,
  ): Promise<CommunicationResult>;
}

// Core Types and Enums

export enum ConsultationType {
  DOCTOR = 'DOCTOR',
  COMPLAINTS = 'COMPLAINTS',
  ESCALATED = 'ESCALATED',
}

export enum DoctorVerdict {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXTRA_TREATMENT_NEEDED = 'EXTRA_TREATMENT_NEEDED',
  REQUIRES_FURTHER_CONSULTATION = 'REQUIRES_FURTHER_CONSULTATION',
}

export enum ComplaintsDecision {
  APPROVE_REFUND = 'APPROVE_REFUND',
  REJECT = 'REJECT',
  PROVIDE_FREE_KIT = 'PROVIDE_FREE_KIT',
  SCHEDULE_DOCTOR_CONSULT = 'SCHEDULE_DOCTOR_CONSULT',
  ESCALATE_TO_SENIOR = 'ESCALATE_TO_SENIOR',
}

export enum CallAttemptStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  MISSED = 'MISSED',
  RESCHEDULED = 'RESCHEDULED',
}

export enum NotificationType {
  CONSULTATION_SCHEDULED = 'CONSULTATION_SCHEDULED',
  CALL_REMINDER = 'CALL_REMINDER',
  CALL_MISSED = 'CALL_MISSED',
  VERDICT_DELIVERED = 'VERDICT_DELIVERED',
  ESCALATION_NOTICE = 'ESCALATION_NOTICE',
}

export enum EscalationReason {
  LEGAL_THREAT = 'LEGAL_THREAT',
  VIP_CUSTOMER = 'VIP_CUSTOMER',
  COMPLEX_CASE = 'COMPLEX_CASE',
  POLICY_EXCEPTION = 'POLICY_EXCEPTION',
  CUSTOMER_DISSATISFACTION = 'CUSTOMER_DISSATISFACTION',
}

export enum SpecialCaseType {
  LEGAL_THREAT = 'LEGAL_THREAT',
  VIP_CUSTOMER = 'VIP_CUSTOMER',
  MEDIA_ATTENTION = 'MEDIA_ATTENTION',
  REGULATORY_COMPLAINT = 'REGULATORY_COMPLAINT',
}

// Core Data Structures

export interface ConsultationResult {
  ticketId: string;
  consultationType: ConsultationType;
  verdict: DoctorVerdict | ComplaintsDecision;
  comments: string;
  nextSteps: string[];
  timestamp: Date;
  consultationId: string;
  additionalData?: Record<string, any>;
}

export interface ConsultationRecord {
  id: string;
  ticketId: string;
  consultationType: ConsultationType;
  consultantName: string;
  startTime: Date;
  endTime?: Date;
  verdict?: DoctorVerdict | ComplaintsDecision;
  comments: string;
  callAttempts: CallAttempt[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CallAttempt {
  id: string;
  attemptNumber: number;
  scheduledTime: Date;
  status: CallAttemptStatus;
  duration?: number; // in minutes
  notes?: string;
  outcome?: string;
  createdAt: Date;
}

export interface EligibilityChecklist {
  ticketId: string;
  userId: string;
  criteria: {
    noPreviousRefund: boolean;
    kitsCompleted: boolean;
    deliveryTimeframes: boolean;
    coachCalls: boolean;
    ticketTiming: boolean;
    kitValidation: boolean;
  };
  details: {
    totalKitsPurchased: number;
    requiredKits: number;
    coachCallsCompleted: number;
    requiredCoachCalls: number;
    ticketRaisedWithinWindow: boolean;
    daysFromLastKit: number;
  };
  overallEligible: boolean;
  reasons: string[];
}

export interface TicketSummary {
  ticketId: string;
  customerInfo: {
    userId: string;
    name: string;
    treatmentDuration: number;
    totalOrderValue: number;
  };
  treatmentHistory: {
    kitsOrdered: number;
    kitsDelivered: number;
    coachCallsCompleted: number;
    treatmentStartDate: Date;
    lastKitOrderDate: Date;
  };
  eligibilityStatus: {
    category: 'A' | 'B';
    eligible: boolean;
    reasons: string[];
  };
  aiInsights: string[];
  riskFactors: string[];
  recommendedAction: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  businessRuleViolations: string[];
}

// Input DTOs

export interface DoctorConsultationInput {
  verdict: DoctorVerdict;
  comments: string;
  prescribeFreeKit?: boolean;
  freeKitQuantity?: number;
  followUpRequired?: boolean;
  followUpDate?: Date;
}

export interface DoctorConsultationResult extends ConsultationResult {
  eligibilityChecklist: EligibilityChecklist;
  freeKitPrescribed?: boolean;
  freeKitDetails?: {
    quantity: number;
    type: string;
    duration: number;
  };
  followUpScheduled?: boolean;
  refundAmount?: number;
}

export interface ComplaintsReviewInput {
  decision: ComplaintsDecision;
  comments: string;
  escalationReason?: EscalationReason;
  freeKitOffer?: {
    quantity: number;
    duration: number;
  };
  specialInstructions?: string;
}

export interface ComplaintsReviewResult extends ConsultationResult {
  escalated: boolean;
  escalationLevel?: number;
  freeKitOffered?: boolean;
  specialCaseHandling?: boolean;
  customerSatisfactionScore?: number;
}

export interface EscalationResult {
  ticketId: string;
  escalationId: string;
  escalatedTo: string;
  escalationLevel: number;
  reason: EscalationReason;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  deadline: Date;
  additionalContext: Record<string, any>;
}

export interface SpecialCaseResult {
  ticketId: string;
  caseType: SpecialCaseType;
  specialInstructions: string[];
  escalationRequired: boolean;
  immediateActions: string[];
  restrictions: string[];
}

/**
 * Strategy pattern interface for different consultation strategies
 */
export interface IConsultationStrategy {
  execute(context: ConsultationContext): Promise<ConsultationResult>;
  canHandle(context: ConsultationContext): boolean;
  getPriority(): number;
}

export interface ConsultationContext {
  ticket: any;
  eligibilityInfo: any;
  customerHistory: any;
  specialFlags: string[];
  consultationType: ConsultationType;
  inputData: any;
}

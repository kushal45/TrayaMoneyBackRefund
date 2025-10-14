import { TicketCategory } from '../../common/enums';

/**
 * Strategy Pattern: Interface for eligibility rule validation
 * Each business rule implements this interface
 */
export interface IEligibilityRule {
  readonly ruleName: string;
  readonly ruleDescription: string;
  readonly priority: number;
  readonly ruleType: EligibilityRuleType;
  readonly weight: number; // Weight for scoring (0-100)
  readonly isCritical: boolean; // If true, failure makes user ineligible

  /**
   * Validates a specific eligibility rule
   * @param context - The eligibility context containing user data
   * @returns Promise<EligibilityRuleResult>
   */
  validate(context: EligibilityContext): Promise<EligibilityRuleResult>;
}

/**
 * Context object containing all necessary data for eligibility checking
 * Follows the Context pattern to encapsulate related data
 */
export interface EligibilityContext {
  userId: string;
  user: UserEligibilityData;
  orders: OrderEligibilityData[];
  coachCalls: CoachCallData[];
  previousTickets: PreviousTicketData[];
  currentDate: Date;
}

/**
 * Result of a single eligibility rule validation
 */
export interface EligibilityRuleResult {
  ruleName: string;
  passed: boolean;
  score: number; // 0-100, used for weighted decision making
  message: string;
  details?: Record<string, any>;
  criticalFailure?: boolean; // If true, makes user immediately ineligible
}

/**
 * Comprehensive eligibility assessment result
 */
export interface EligibilityAssessment {
  userId: string;
  isEligible: boolean;
  category: TicketCategory;
  overallScore: number;
  eligibilityLevel: EligibilityLevel;
  ruleResults: EligibilityRuleResult[];
  ineligibilityReasons: string[];
  recommendations?: string[];
  assessedAt: Date;
  context: EligibilityContextSummary;
}

/**
 * Simplified user data for eligibility checking
 */
export interface UserEligibilityData {
  id: string;
  name: string;
  email: string;
  treatmentStartDate: Date;
  treatmentPeriodMonths: number;
  totalCoachCalls: number;
  hasPreviousRefund: boolean;
  lastRefundDate?: Date;
  totalRefundReceived: number;
  isActive: boolean;
}

/**
 * Order data relevant for eligibility
 */
export interface OrderEligibilityData {
  id: string;
  orderNumber: string;
  orderDate: Date;
  deliveredAt?: Date;
  totalAmount: number;
  paymentMethod: string;
  status: string;
  productCount: number;
  isValidKit: boolean;
  items: OrderItemData[];
}

/**
 * Order item data
 */
export interface OrderItemData {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  category?: string;
}

/**
 * Coach call data for eligibility
 */
export interface CoachCallData {
  id: string;
  callDate: Date;
  duration: number;
  status: string;
  coachName?: string;
}

/**
 * Previous ticket data for checking refund history
 */
export interface PreviousTicketData {
  id: string;
  ticketId: string;
  createdAt: Date;
  status: string;
  category: TicketCategory;
  approvedRefundAmount?: number;
  resolvedAt?: Date;
}

interface EligibilityTimeframe {
  startDate: Date;
  endDate: Date;
  remainingDays: number;
}

/**
 * Context summary for the assessment
 */
export interface EligibilityContextSummary {
  treatmentDays: number;
  deliveredKitCount: number;
  validKitCount: number;
  totalAmountSpent: number;
  coachCallCount: number;
  previousRefundCount: number;
  daysSinceLastOrder: number;
  treatmentPeriodMonths: number;
  requiredKitCount: number;
  eligibilityTimeframe: EligibilityTimeframe;
}

/**
 * Eligibility levels for nuanced classification
 */
export enum EligibilityLevel {
  FULLY_ELIGIBLE = 'FULLY_ELIGIBLE',
  CONDITIONALLY_ELIGIBLE = 'CONDITIONALLY_ELIGIBLE',
  BORDERLINE = 'BORDERLINE',
  INELIGIBLE = 'INELIGIBLE',
  DISQUALIFIED = 'DISQUALIFIED',
}

/**
 * Factory Pattern: Interface for creating eligibility rules
 */
export interface IEligibilityRuleFactory {
  createRule(ruleType: EligibilityRuleType): IEligibilityRule;
  createAllRules(): IEligibilityRule[];
  getRuleMetadata(): EligibilityRuleMetadata[];
}

/**
 * Types of eligibility rules
 */
export enum EligibilityRuleType {
  PREVIOUS_REFUND = 'PREVIOUS_REFUND',
  KIT_REQUIREMENTS = 'KIT_REQUIREMENTS',
  DELIVERY_TIMEFRAMES = 'DELIVERY_TIMEFRAMES',
  COACH_CALLS = 'COACH_CALLS',
  TICKET_TIMING = 'TICKET_TIMING',
  KIT_VALIDATION = 'KIT_VALIDATION',
  TREATMENT_DURATION = 'TREATMENT_DURATION',
}

/**
 * Metadata about eligibility rules
 */
export interface EligibilityRuleMetadata {
  ruleType: EligibilityRuleType;
  name: string;
  description: string;
  weight: number;
  isCritical: boolean;
  parameters?: Record<string, any>;
}

/**
 * Builder Pattern: Interface for building eligibility assessment
 */
export interface IEligibilityAssessmentBuilder {
  setUserId(userId: string): IEligibilityAssessmentBuilder;
  setContext(context: EligibilityContext): IEligibilityAssessmentBuilder;
  addRuleResult(result: EligibilityRuleResult): IEligibilityAssessmentBuilder;
  calculateOverallScore(): IEligibilityAssessmentBuilder;
  determineCategory(): IEligibilityAssessmentBuilder;
  generateRecommendations(): IEligibilityAssessmentBuilder;
  build(): EligibilityAssessment;
}

/**
 * Service interface for eligibility operations
 */
export interface IEligibilityService {
  checkEligibility(userId: string): Promise<EligibilityAssessment>;
  getIneligibilityReason(userId: string): Promise<string[]>;
  classifyUser(userId: string): Promise<TicketCategory>;
  validateSpecificRule(
    userId: string,
    ruleType: EligibilityRuleType,
  ): Promise<EligibilityRuleResult>;
  getEligibilityContext(userId: string): Promise<EligibilityContext>;
}

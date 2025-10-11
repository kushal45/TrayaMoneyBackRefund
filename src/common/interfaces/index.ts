import { TicketCategory } from '../enums';

export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  message: string;
  timestamp: string;
  ticketId?: string;
  category?: TicketCategory;
  eligibilityStatus?: EligibilityStatus;
}

export interface EligibilityStatus {
  eligible: boolean;
  reasons: string[];
  category: TicketCategory;
  checks: EligibilityChecks;
}

export interface EligibilityChecks {
  hasNoPreviousRefund: boolean;
  hasRequiredKits: boolean;
  hasRequiredCoachCalls: boolean;
  isWithinTimeframe: boolean;
  isTicketTimely: boolean;
  kitValidation: boolean;
  treatmentPeriod: number; // in months
  requiredKits: number;
  deliveredKits: number;
  coachCalls: number;
  daysFromLastKit: number;
}

export interface RefundCalculation {
  totalPaid: number;
  totalRefunded: number;
  eligibleAmount: number;
  orderBreakdown: OrderBreakdown[];
  refundHistory: RefundHistory[];
}

export interface OrderBreakdown {
  orderId: string;
  amount: number;
  paymentMethod: string;
  deliveredAt: Date;
  products: ProductInfo[];
}

export interface ProductInfo {
  name: string;
  quantity: number;
  price: number;
}

export interface RefundHistory {
  refundId: string;
  amount: number;
  processedAt: Date;
  reason: string;
}

export interface CommunicationTemplate {
  type: string;
  message: string;
  to: string;
  data: any;
}

export interface DoctorConsultationResult {
  verdict: string;
  comments: string;
  eligibilityChecklist: EligibilityChecks;
  prescribedKits?: number;
}

export interface ComplaintsReviewResult {
  verdict: string;
  comments: string;
  nextSteps: string[];
  freeKitsProvided?: number;
}

export interface FinanceProcessingResult {
  processed: boolean;
  method: string;
  timeline: string;
  trackingInfo?: string;
  bankDetailsRequired?: boolean;
}
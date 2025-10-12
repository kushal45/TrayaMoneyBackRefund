import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsNotEmpty,
  Min,
  Max,
  ValidateNested,
  IsArray,
  IsDateString,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  ComplaintsDecision,
  EscalationReason,
  SpecialCaseType,
  ConsultationType,
} from '../../common/interfaces/consultation.interface';

export class FreeKitOfferDto {
  @IsNumber()
  @Min(1, { message: 'Free kit quantity must be at least 1' })
  @Max(6, { message: 'Free kit quantity cannot exceed 6 for complaints team' })
  quantity: number;

  @IsNumber()
  @Min(1, { message: 'Duration must be at least 1 month' })
  @Max(12, { message: 'Duration cannot exceed 12 months' })
  duration: number;

  @IsOptional()
  @IsString()
  kitType?: string;

  @IsOptional()
  @IsString()
  deliveryInstructions?: string;
}

export class ComplaintsReviewInputDto {
  @IsEnum(ComplaintsDecision, {
    message:
      'Decision must be one of: APPROVE_REFUND, REJECT, PROVIDE_FREE_KIT, SCHEDULE_DOCTOR_CONSULT, ESCALATE_TO_SENIOR',
  })
  decision: ComplaintsDecision;

  @IsString()
  @IsNotEmpty({ message: 'Comments are required for complaints review' })
  comments: string;

  @IsOptional()
  @IsEnum(EscalationReason)
  escalationReason?: EscalationReason;

  @IsOptional()
  @ValidateNested()
  @Type(() => FreeKitOfferDto)
  freeKitOffer?: FreeKitOfferDto;

  @IsOptional()
  @IsString()
  specialInstructions?: string;

  @IsOptional()
  @IsString()
  rejectionReason?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  customerSatisfactionScore?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  followUpActions?: string[];
}

export class EscalateTicketDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @IsEnum(EscalationReason, {
    message:
      'Escalation reason must be one of: LEGAL_THREAT, VIP_CUSTOMER, COMPLEX_CASE, POLICY_EXCEPTION, CUSTOMER_DISSATISFACTION',
  })
  escalationReason: EscalationReason;

  @IsString()
  @IsNotEmpty({ message: 'Escalation comments are required' })
  comments: string;

  @IsOptional()
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

  @IsOptional()
  @IsDateString()
  deadline?: string;

  @IsOptional()
  @IsString()
  escalatedTo?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalContext?: string[];
}

export class HandleSpecialCaseDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @IsEnum(SpecialCaseType, {
    message:
      'Case type must be one of: LEGAL_THREAT, VIP_CUSTOMER, MEDIA_ATTENTION, REGULATORY_COMPLAINT',
  })
  caseType: SpecialCaseType;

  @IsString()
  @IsNotEmpty({ message: 'Special case handling comments are required' })
  handlingNotes: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  immediateActions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  restrictions?: string[];

  @IsOptional()
  @IsBoolean()
  requiresLegalReview?: boolean;

  @IsOptional()
  @IsString()
  legalTeamContact?: string;
}

// Response DTOs

export class ComplaintsReviewResponseDto {
  success: boolean;
  data: {
    reviewId: string;
    ticketId: string;
    decision: ComplaintsDecision;
    comments: string;
    escalated: boolean;
    escalationLevel?: number;
    freeKitOffered?: boolean;
    freeKitDetails?: {
      quantity: number;
      duration: number;
      type: string;
      estimatedDelivery: string;
    };
    specialCaseHandling?: boolean;
    customerSatisfactionScore?: number;
    nextSteps: string[];
    timeline: {
      reviewed: string;
      nextAction: string;
      expectedResolution: string;
    };
    communicationsSent: boolean;
  };
  message: string;
  timestamp: string;
  consultationType: ConsultationType;
}

export class EscalationResponseDto {
  success: boolean;
  data: {
    escalationId: string;
    ticketId: string;
    escalatedTo: string;
    escalationLevel: number;
    reason: EscalationReason;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    deadline: Date;
    status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
    additionalContext: Record<string, any>;
    timeline: {
      escalated: string;
      acknowledged?: string;
      expectedResolution: string;
    };
  };
  message: string;
  timestamp: string;
}

export class SpecialCaseResponseDto {
  success: boolean;
  data: {
    caseId: string;
    ticketId: string;
    caseType: SpecialCaseType;
    specialInstructions: string[];
    escalationRequired: boolean;
    immediateActions: string[];
    restrictions: string[];
    legalReviewRequired?: boolean;
    legalTeamContact?: string;
    status: 'ACTIVE' | 'RESOLVED' | 'ESCALATED';
    createdAt: string;
    lastUpdated: string;
  };
  message: string;
  timestamp: string;
}

// Query DTOs

export class ComplaintsQueryDto {
  @IsOptional()
  @IsString()
  ticketId?: string;

  @IsOptional()
  @IsEnum(ComplaintsDecision)
  decision?: ComplaintsDecision;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  agentName?: string;

  @IsOptional()
  @IsBoolean()
  escalated?: boolean;

  @IsOptional()
  @IsEnum(EscalationReason)
  escalationReason?: EscalationReason;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Transform(({ value }) => parseInt(value) || 1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Transform(({ value }) => parseInt(value) || 10)
  limit?: number = 10;
}

export class EscalationQueryDto {
  @IsOptional()
  @IsString()
  ticketId?: string;

  @IsOptional()
  @IsEnum(EscalationReason)
  reason?: EscalationReason;

  @IsOptional()
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

  @IsOptional()
  @IsEnum(['PENDING', 'IN_PROGRESS', 'RESOLVED'])
  status?: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';

  @IsOptional()
  @IsString()
  escalatedTo?: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Transform(({ value }) => parseInt(value) || 1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Transform(({ value }) => parseInt(value) || 10)
  limit?: number = 10;
}

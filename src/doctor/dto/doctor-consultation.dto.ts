import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsDateString,
  IsNotEmpty,
  Min,
  Max,
  ValidateNested,
  IsArray,
  ArrayMinSize,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  DoctorVerdict,
  EscalationReason,
  ConsultationType,
} from '../../common/interfaces/consultation.interface';

export class DoctorConsultationInputDto {
  @IsEnum(DoctorVerdict, {
    message:
      'Verdict must be one of: APPROVED, REJECTED, EXTRA_TREATMENT_NEEDED, REQUIRES_FURTHER_CONSULTATION',
  })
  verdict: DoctorVerdict;

  @IsString()
  @IsNotEmpty({ message: 'Comments are required for doctor consultation' })
  comments: string;

  @IsOptional()
  @IsBoolean()
  prescribeFreeKit?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1, { message: 'Free kit quantity must be at least 1' })
  @Max(12, { message: 'Free kit quantity cannot exceed 12' })
  freeKitQuantity?: number;

  @IsOptional()
  @IsBoolean()
  followUpRequired?: boolean;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => {
    const date = new Date(value);
    const now = new Date();
    if (date <= now) {
      throw new Error('Follow-up date must be in the future');
    }
    return value;
  })
  followUpDate?: string;
}

export class CallAttemptDto {
  @IsNumber()
  @Min(1)
  @Max(3)
  attemptNumber: number;

  @IsOptional()
  @IsDateString()
  scheduledTime?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  outcome?: string;
}

export class SimulateConsultationDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => DoctorConsultationInputDto)
  doctorInput?: DoctorConsultationInputDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CallAttemptDto)
  callAttempts?: CallAttemptDto[];

  @IsOptional()
  @IsString()
  specialInstructions?: string;
}

export class EligibilityChecklistRequestDto {
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return value;
  })
  includeDetailedAnalysis?: boolean;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return value;
  })
  includeRiskAssessment?: boolean;
}

export class TicketSummaryRequestDto {
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return value;
  })
  includeAIInsights?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.split(',').map(v => v.trim());
    }
    return value;
  })
  additionalContextFields?: string[];
}

export class ValidateVerdictDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @IsEnum(DoctorVerdict)
  verdict: DoctorVerdict;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsOptional()
  @IsBoolean()
  overrideBusinessRules?: boolean;
}

// Response DTOs

export class DoctorConsultationResponseDto {
  success: boolean;
  data: {
    consultationId: string;
    ticketId: string;
    verdict: DoctorVerdict;
    comments: string;
    eligibilityChecklist: any;
    freeKitPrescribed?: boolean;
    freeKitDetails?: {
      quantity: number;
      type: string;
      duration: number;
    };
    followUpScheduled?: boolean;
    refundAmount?: number;
    nextSteps: string[];
    callAttempts: any[];
    communicationsSent: boolean;
  };
  message: string;
  timestamp: string;
  consultationType: ConsultationType;
}

export class EligibilityChecklistResponseDto {
  success: boolean;
  data: {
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
    riskFactors?: string[];
    detailedAnalysis?: any;
  };
  message: string;
  timestamp: string;
}

export class TicketSummaryResponseDto {
  success: boolean;
  data: {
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
    aiInsights?: string[];
    riskFactors: string[];
    recommendedAction: string;
    complexity: 'LOW' | 'MEDIUM' | 'HIGH';
    confidence: number;
  };
  message: string;
  timestamp: string;
}

export class ValidationResultResponseDto {
  success: boolean;
  data: {
    valid: boolean;
    errors: string[];
    warnings: string[];
    businessRuleViolations: string[];
    recommendations?: string[];
    confidence: number;
  };
  message: string;
  timestamp: string;
}

// Query DTOs for listing and filtering

export class DoctorConsultationQueryDto {
  @IsOptional()
  @IsString()
  ticketId?: string;

  @IsOptional()
  @IsEnum(DoctorVerdict)
  verdict?: DoctorVerdict;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  doctorName?: string;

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

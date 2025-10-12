import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsNumber,
  IsArray,
} from 'class-validator';
import { TicketCategory } from '../../common/enums';
import {
  EligibilityLevel,
  EligibilityRuleType,
} from '../interfaces/eligibility.interfaces';

/**
 * Request DTO for checking user eligibility
 */
export class CheckEligibilityDto {
  @IsString()
  userId: string;

  @IsOptional()
  @IsBoolean()
  includeDetails?: boolean = true;

  @IsOptional()
  @IsBoolean()
  includeRecommendations?: boolean = true;
}

/**
 * Request DTO for validating specific rules
 */
export class ValidateRuleDto {
  @IsString()
  userId: string;

  @IsEnum(EligibilityRuleType)
  ruleType: EligibilityRuleType;
}

/**
 * Response DTO for eligibility assessment
 */
export class EligibilityAssessmentDto {
  userId: string;
  isEligible: boolean;
  category: TicketCategory;
  overallScore: number;
  eligibilityLevel: EligibilityLevel;
  ruleResults: EligibilityRuleResultDto[];
  ineligibilityReasons: string[];
  recommendations?: string[];
  assessedAt: Date;
  context: EligibilityContextSummaryDto;
}

/**
 * Response DTO for individual rule results
 */
export class EligibilityRuleResultDto {
  ruleName: string;
  passed: boolean;
  score: number;
  message: string;
  details?: Record<string, any>;
  criticalFailure?: boolean;
  ruleType: EligibilityRuleType;
  weight: number;
}

/**
 * Response DTO for eligibility context summary
 */
export class EligibilityContextSummaryDto {
  treatmentDays: number;
  deliveredKitCount: number;
  validKitCount: number;
  totalAmountSpent: number;
  coachCallCount: number;
  previousRefundCount: number;
  daysSinceLastOrder: number;
  treatmentPeriodMonths: number;
  requiredKitCount: number;
  eligibilityTimeframe: {
    startDate: Date;
    endDate: Date;
    remainingDays: number;
  };
}

/**
 * Response DTO for user category classification
 */
export class UserCategoryDto {
  userId: string;
  category: TicketCategory;
  categoryReason: string;
  confidence: number; // 0-100
  eligibilityScore: number;
  classifiedAt: Date;
}

/**
 * Response DTO for ineligibility reasons
 */
export class IneligibilityReasonsDto {
  userId: string;
  reasons: DetailedReasonDto[];
  primaryReason: string;
  canRetryAt?: Date;
  nextSteps: string[];
}

/**
 * Detailed reason for ineligibility
 */
export class DetailedReasonDto {
  rule: string;
  reason: string;
  details: Record<string, any>;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  suggestion?: string;
}

/**
 * Response DTO for eligibility rule metadata
 */
export class EligibilityRuleMetadataDto {
  ruleType: EligibilityRuleType;
  name: string;
  description: string;
  weight: number;
  isCritical: boolean;
  parameters?: Record<string, any>;
  examples: {
    passing: Record<string, any>;
    failing: Record<string, any>;
  };
}

/**
 * Request DTO for bulk eligibility checks
 */
export class BulkEligibilityCheckDto {
  @IsArray()
  @IsString({ each: true })
  userIds: string[];

  @IsOptional()
  @IsBoolean()
  includeDetails?: boolean = false;

  @IsOptional()
  @IsNumber()
  concurrency?: number = 5;
}

/**
 * Response DTO for bulk eligibility results
 */
export class BulkEligibilityResultDto {
  results: EligibilityAssessmentDto[];
  summary: {
    total: number;
    eligible: number;
    ineligible: number;
    categoryA: number;
    categoryB: number;
    processingTime: number;
  };
  processedAt: Date;
}

/**
 * Response DTO for eligibility statistics
 */
export class EligibilityStatsDto {
  totalAssessments: number;
  eligibleCount: number;
  ineligibleCount: number;
  categoryACount: number;
  categoryBCount: number;
  averageScore: number;
  commonFailureReasons: Array<{
    reason: string;
    count: number;
    percentage: number;
  }>;
  rulePerformance: Array<{
    rule: string;
    passRate: number;
    failureCount: number;
  }>;
}

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ValidationPipe,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { EligibilityService } from './eligibility.service';
import { TicketCategory } from '../common/enums';
import { ApiResponse } from '../common/interfaces';
import { DEFAULT_API_RESPONSE } from '../common/constants';
import { EligibilityRuleType } from './interfaces/eligibility.interfaces';
import {
  CheckEligibilityDto,
  ValidateRuleDto,
  BulkEligibilityCheckDto,
  EligibilityAssessmentDto,
  UserCategoryDto,
  IneligibilityReasonsDto,
  BulkEligibilityResultDto,
  EligibilityStatsDto,
  EligibilityRuleMetadataDto,
  EligibilityRuleResultDto,
} from './dto';

/**
 * EligibilityController - Comprehensive RESTful API for eligibility operations
 * Implements all the endpoints specified in MVP_Planning.md Phase 2.1
 */
@Controller('eligibility')
export class EligibilityController {
  private readonly logger = new Logger(EligibilityController.name);

  constructor(private readonly eligibilityService: EligibilityService) {}

  /**
   * GET /eligibility/check/:userId - Main eligibility check endpoint
   * Returns comprehensive eligibility assessment with detailed breakdown
   */
  @Get('check/:userId')
  async checkEligibility(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query('includeDetails') includeDetails: boolean = true,
    @Query('includeRecommendations') includeRecommendations: boolean = true,
  ): Promise<ApiResponse<EligibilityAssessmentDto>> {
    try {
      this.logger.log(`Checking eligibility for user: ${userId}`);

      const assessment = await this.eligibilityService.checkEligibility(userId);

      // Transform to DTO
      const assessmentDto: EligibilityAssessmentDto = {
        userId: assessment.userId,
        isEligible: assessment.isEligible,
        category: assessment.category,
        overallScore: assessment.overallScore,
        eligibilityLevel: assessment.eligibilityLevel,
        ruleResults: includeDetails
          ? assessment.ruleResults.map((rule) => ({
              ruleName: rule.ruleName,
              passed: rule.passed,
              score: rule.score,
              message: rule.message,
              details: rule.details,
              criticalFailure: rule.criticalFailure,
              ruleType: this.getRuleTypeByName(rule.ruleName),
              weight: this.getRuleWeight(rule.ruleName),
            }))
          : [],
        ineligibilityReasons: assessment.ineligibilityReasons,
        recommendations: includeRecommendations
          ? assessment.recommendations
          : undefined,
        assessedAt: assessment.assessedAt,
        context: {
          ...assessment.context,
        },
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: assessmentDto,
        message: `User is ${assessment.isEligible ? 'eligible' : 'ineligible'} for money-back refund`,
        category: assessment.category,
        eligibilityStatus: {
          eligible: assessment.isEligible,
          reasons: assessment.ineligibilityReasons,
          category: assessment.category,
          checks: {
            hasNoPreviousRefund:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Previous Refund Check',
              )?.passed || false,
            hasRequiredKits:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Kit Requirements Check',
              )?.passed || false,
            hasRequiredCoachCalls:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Coach Calls Check',
              )?.passed || false,
            isWithinTimeframe:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Delivery Timeframes Check',
              )?.passed || false,
            isTicketTimely:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Ticket Timing Check',
              )?.passed || false,
            kitValidation:
              assessment.ruleResults.find(
                (r) => r.ruleName === 'Kit Validation Check',
              )?.passed || false,
            treatmentPeriod: assessment.context.treatmentPeriodMonths,
            requiredKits: assessment.context.requiredKitCount,
            deliveredKits: assessment.context.validKitCount,
            coachCalls: assessment.context.coachCallCount,
            daysFromLastKit: assessment.context.daysSinceLastOrder,
          },
        },
      };
    } catch (error) {
      this.logger.error(`Eligibility check failed for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * GET /eligibility/classify/:userId - Get user category classification
   * Returns Category A (eligible) or Category B (ineligible)
   */
  @Get('classify/:userId')
  async classifyUser(
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<ApiResponse<UserCategoryDto>> {
    try {
      const assessment = await this.eligibilityService.checkEligibility(userId);

      const categoryDto: UserCategoryDto = {
        userId,
        category: assessment.category,
        categoryReason: this.getCategoryReason(assessment),
        confidence: this.calculateConfidence(assessment),
        eligibilityScore: assessment.overallScore,
        classifiedAt: new Date(),
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: categoryDto,
        message: `User classified as Category ${assessment.category}`,
        category: assessment.category,
      };
    } catch (error) {
      this.logger.error(`Classification failed for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * GET /eligibility/reasons/:userId - Get detailed ineligibility reasons
   * Returns specific reasons why a user is not eligible
   */
  @Get('reasons/:userId')
  async getIneligibilityReasons(
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<ApiResponse<IneligibilityReasonsDto>> {
    try {
      const assessment = await this.eligibilityService.checkEligibility(userId);

      const reasonsDto: IneligibilityReasonsDto = {
        userId,
        reasons: assessment.ruleResults
          .filter((rule) => !rule.passed)
          .map((rule) => ({
            rule: rule.ruleName,
            reason: rule.message,
            details: rule.details || {},
            severity: rule.criticalFailure ? 'CRITICAL' : 'HIGH',
            suggestion: this.getRuleSuggestion(rule.ruleName),
          })),
        primaryReason: assessment.ineligibilityReasons[0] ?? '',
        nextSteps: assessment.recommendations || [],
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: reasonsDto,
        message: `Found ${reasonsDto.reasons.length} eligibility issues`,
      };
    } catch (error) {
      this.logger.error(
        `Failed to get ineligibility reasons for user ${userId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * POST /eligibility/validate-rule - Validate a specific eligibility rule
   * Allows testing individual rules for debugging/analysis
   */
  @Post('validate-rule')
  @HttpCode(HttpStatus.OK)
  async validateSpecificRule(
    @Body(ValidationPipe) validateRuleDto: ValidateRuleDto,
  ): Promise<ApiResponse<EligibilityRuleResultDto>> {
    try {
      const result = await this.eligibilityService.validateSpecificRule(
        validateRuleDto.userId,
        validateRuleDto.ruleType,
      );

      const resultDto: EligibilityRuleResultDto = {
        ruleName: result.ruleName,
        passed: result.passed,
        score: result.score,
        message: result.message,
        details: result.details,
        criticalFailure: result.criticalFailure,
        ruleType: validateRuleDto.ruleType,
        weight: this.getRuleWeight(result.ruleName),
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: resultDto,
        message: `Rule ${result.ruleName}: ${result.passed ? 'PASSED' : 'FAILED'}`,
      };
    } catch (error) {
      this.logger.error(`Rule validation failed:`, error);
      throw error;
    }
  }

  /**
   * POST /eligibility/bulk-check - Bulk eligibility check for multiple users
   * Efficiently processes multiple users with controlled concurrency
   */
  @Post('bulk-check')
  @HttpCode(HttpStatus.OK)
  async bulkCheckEligibility(
    @Body(ValidationPipe) bulkCheckDto: BulkEligibilityCheckDto,
  ): Promise<ApiResponse<BulkEligibilityResultDto>> {
    try {
      this.logger.log(
        `Starting bulk eligibility check for ${bulkCheckDto.userIds.length} users`,
      );

      const startTime = Date.now();
      const results = await this.eligibilityService.bulkCheckEligibility(
        bulkCheckDto.userIds,
        bulkCheckDto.concurrency || 5,
      );
      const processingTime = Date.now() - startTime;

      const eligible = results.filter((r) => r.isEligible).length;
      const categoryA = results.filter(
        (r) => r.category === TicketCategory.A,
      ).length;
      const categoryB = results.filter(
        (r) => r.category === TicketCategory.B,
      ).length;

      const bulkResultDto: BulkEligibilityResultDto = {
        results: bulkCheckDto.includeDetails
          ? results.map((r) => this.transformToAssessmentDto(r))
          : results.map(
              (r) =>
                ({
                  userId: r.userId,
                  isEligible: r.isEligible,
                  category: r.category,
                  overallScore: r.overallScore,
                }) as any,
            ),
        summary: {
          total: results.length,
          eligible,
          ineligible: results.length - eligible,
          categoryA,
          categoryB,
          processingTime,
        },
        processedAt: new Date(),
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: bulkResultDto,
        message: `Bulk check completed: ${eligible}/${results.length} users eligible`,
      };
    } catch (error) {
      this.logger.error(`Bulk eligibility check failed:`, error);
      throw error;
    }
  }

  /**
   * GET /eligibility/rules - Get metadata for all eligibility rules
   * Useful for documentation and debugging
   */
  @Get('rules')
  async getRuleMetadata(): Promise<ApiResponse<EligibilityRuleMetadataDto[]>> {
    try {
      const metadata = this.eligibilityService.getRuleMetadata();

      const metadataDto: EligibilityRuleMetadataDto[] = metadata.map(
        (rule) => ({
          ...rule,
          examples: {
            passing: this.getRulePassingExample(rule.ruleType),
            failing: this.getRuleFailingExample(rule.ruleType),
          },
        }),
      );

      return {
        ...DEFAULT_API_RESPONSE,
        data: metadataDto,
        message: `Found ${metadata.length} eligibility rules`,
      };
    } catch (error) {
      this.logger.error(`Failed to get rule metadata:`, error);
      throw error;
    }
  }

  /**
   * GET /eligibility/stats - Get eligibility statistics
   * Provides analytics and insights for business intelligence
   */
  @Get('stats')
  async getEligibilityStats(): Promise<ApiResponse<EligibilityStatsDto>> {
    try {
      const stats = await this.eligibilityService.getEligibilityStats();

      return {
        ...DEFAULT_API_RESPONSE,
        data: stats,
        message: 'Eligibility statistics retrieved successfully',
      };
    } catch (error) {
      this.logger.error(`Failed to get eligibility stats:`, error);
      throw error;
    }
  }

  /**
   * GET /eligibility/health - Health check endpoint
   * Verifies the eligibility service is functioning properly
   */
  @Get('health')
  async healthCheck(): Promise<ApiResponse<any>> {
    try {
      const health = await this.eligibilityService.healthCheck();

      return {
        ...DEFAULT_API_RESPONSE,
        data: health,
        message: `Eligibility service is ${health.status}`,
      };
    } catch (error) {
      this.logger.error(`Health check failed:`, error);
      throw error;
    }
  }

  // Helper methods for data transformation and utility functions

  private getRuleTypeByName(ruleName: string): EligibilityRuleType {
    const ruleTypeMap: Record<string, EligibilityRuleType> = {
      'Previous Refund Check': EligibilityRuleType.PREVIOUS_REFUND,
      'Kit Requirements Check': EligibilityRuleType.KIT_REQUIREMENTS,
      'Coach Calls Check': EligibilityRuleType.COACH_CALLS,
      'Delivery Timeframes Check': EligibilityRuleType.DELIVERY_TIMEFRAMES,
      'Ticket Timing Check': EligibilityRuleType.TICKET_TIMING,
      'Kit Validation Check': EligibilityRuleType.KIT_VALIDATION,
      'Treatment Duration Check': EligibilityRuleType.TREATMENT_DURATION,
    };
    return ruleTypeMap[ruleName] || EligibilityRuleType.KIT_REQUIREMENTS;
  }

  private getRuleWeight(ruleName: string): number {
    const weights: Record<string, number> = {
      'Previous Refund Check': 25,
      'Kit Requirements Check': 20,
      'Coach Calls Check': 15,
      'Delivery Timeframes Check': 15,
      'Ticket Timing Check': 10,
      'Kit Validation Check': 10,
      'Treatment Duration Check': 5,
    };
    return weights[ruleName] || 1;
  }

  private getCategoryReason(assessment: any): string {
    if (assessment.category === TicketCategory.A) {
      return assessment.eligibilityLevel === 'FULLY_ELIGIBLE'
        ? 'User meets all eligibility criteria'
        : 'User meets most eligibility criteria';
    }
    return (
      assessment.ineligibilityReasons?.[0] ||
      'User does not meet eligibility requirements'
    );
  }

  private calculateConfidence(assessment: any): number {
    // Calculate confidence based on score and number of passed rules
    const passedRules = assessment.ruleResults.filter(
      (r: any) => r.passed,
    ).length;
    const totalRules = assessment.ruleResults.length;
    const rulePassRate = totalRules > 0 ? (passedRules / totalRules) * 100 : 0;

    // Combine score and rule pass rate for confidence
    return Math.round((assessment.overallScore + rulePassRate) / 2);
  }

  private getRuleSuggestion(ruleName: string): string {
    const suggestions: Record<string, string> = {
      'Previous Refund Check':
        'User has already received a refund and cannot receive another',
      'Kit Requirements Check':
        'Complete all required kit orders for your treatment period',
      'Coach Calls Check': 'Schedule and complete at least 3 coach calls',
      'Delivery Timeframes Check':
        'Ensure kits are delivered within the specified timeframe',
      'Ticket Timing Check':
        'Raise ticket within 30 days of placing final kit order',
      'Kit Validation Check': 'Ensure each order contains at least 3 products',
      'Treatment Duration Check':
        'Continue treatment for the minimum required duration',
    };
    return (
      suggestions[ruleName] ||
      'Review the specific requirement and take appropriate action'
    );
  }

  private getRulePassingExample(
    ruleType: EligibilityRuleType,
  ): Record<string, any> {
    // Return example data that would pass the rule
    const examples: Record<EligibilityRuleType, Record<string, any>> = {
      [EligibilityRuleType.PREVIOUS_REFUND]: {
        hasPreviousRefund: false,
        refundHistory: [],
      },
      [EligibilityRuleType.KIT_REQUIREMENTS]: {
        deliveredKits: 5,
        requiredKits: 5,
      },
      [EligibilityRuleType.COACH_CALLS]: {
        completedCalls: 4,
        minimumRequired: 3,
      },
      [EligibilityRuleType.DELIVERY_TIMEFRAMES]: {
        withinTimeframe: true,
        daysRemaining: 30,
      },
      [EligibilityRuleType.TICKET_TIMING]: {
        daysSinceLastOrder: 15,
        maxAllowed: 30,
      },
      [EligibilityRuleType.KIT_VALIDATION]: {
        allValidKits: true,
        averageProducts: 4,
      },
      [EligibilityRuleType.TREATMENT_DURATION]: {
        treatmentMonths: 4,
        minimumRequired: 3,
      },
    };
    return examples[ruleType] || {};
  }

  private getRuleFailingExample(
    ruleType: EligibilityRuleType,
  ): Record<string, any> {
    // Return example data that would fail the rule
    const examples: Record<EligibilityRuleType, Record<string, any>> = {
      [EligibilityRuleType.PREVIOUS_REFUND]: {
        hasPreviousRefund: true,
        lastRefundAmount: 15000,
      },
      [EligibilityRuleType.KIT_REQUIREMENTS]: {
        deliveredKits: 3,
        requiredKits: 5,
      },
      [EligibilityRuleType.COACH_CALLS]: {
        completedCalls: 2,
        minimumRequired: 3,
      },
      [EligibilityRuleType.DELIVERY_TIMEFRAMES]: {
        withinTimeframe: false,
        daysOverdue: 45,
      },
      [EligibilityRuleType.TICKET_TIMING]: {
        daysSinceLastOrder: 45,
        maxAllowed: 30,
      },
      [EligibilityRuleType.KIT_VALIDATION]: {
        invalidKits: 2,
        insufficientProducts: true,
      },
      [EligibilityRuleType.TREATMENT_DURATION]: {
        treatmentMonths: 2,
        minimumRequired: 3,
      },
    };
    return examples[ruleType] || {};
  }

  private transformToAssessmentDto(assessment: any): EligibilityAssessmentDto {
    return {
      userId: assessment.userId,
      isEligible: assessment.isEligible,
      category: assessment.category,
      overallScore: assessment.overallScore,
      eligibilityLevel: assessment.eligibilityLevel,
      ruleResults: assessment.ruleResults || [],
      ineligibilityReasons: assessment.ineligibilityReasons || [],
      recommendations: assessment.recommendations,
      assessedAt: assessment.assessedAt,
      context: assessment.context,
    };
  }
}

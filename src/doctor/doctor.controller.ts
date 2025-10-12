import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpException,
  HttpStatus,
  Logger,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { DoctorService } from './doctor.service';
import {
  DoctorConsultationInputDto,
  SimulateConsultationDto,
  EligibilityChecklistRequestDto,
  TicketSummaryRequestDto,
  ValidateVerdictDto,
  DoctorConsultationResponseDto,
  EligibilityChecklistResponseDto,
  TicketSummaryResponseDto,
  ValidationResultResponseDto,
  DoctorConsultationQueryDto,
} from './dto/doctor-consultation.dto';
import {
  ConsultationType,
  DoctorVerdict,
} from '../common/interfaces/consultation.interface';

/**
 * Doctor Controller implementing comprehensive consultation endpoints
 * Following RESTful principles and proper error handling
 * Implements comprehensive validation and response formatting
 */
@Controller('doctor')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class DoctorController {
  private readonly logger = new Logger(DoctorController.name);

  constructor(private readonly doctorService: DoctorService) {}

  /**
   * Simulate doctor consultation for a ticket
   * POST /doctor/consult/:ticketId
   */
  @Post('consult/:ticketId')
  async simulateConsultation(
    @Param('ticketId') ticketId: string,
    @Body() simulateConsultationDto: SimulateConsultationDto,
  ): Promise<DoctorConsultationResponseDto> {
    this.logger.log(`Doctor consultation request for ticket: ${ticketId}`);

    try {
      if (!ticketId || ticketId.trim() === '') {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket ID is required',
            error: 'Invalid ticket ID provided',
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      // Convert string date to Date object if followUpDate exists
      const doctorInput = simulateConsultationDto.doctorInput
        ? {
            ...simulateConsultationDto.doctorInput,
            followUpDate: simulateConsultationDto.doctorInput.followUpDate
              ? new Date(simulateConsultationDto.doctorInput.followUpDate)
              : undefined,
          }
        : undefined;

      const result = await this.doctorService.simulateConsultation(
        ticketId,
        doctorInput,
      );

      const response: DoctorConsultationResponseDto = {
        success: true,
        data: {
          consultationId: result.consultationId,
          ticketId: result.ticketId,
          verdict: result.verdict as DoctorVerdict,
          comments: result.comments,
          eligibilityChecklist: result.eligibilityChecklist,
          freeKitPrescribed: result.freeKitPrescribed,
          freeKitDetails: result.freeKitDetails,
          followUpScheduled: result.followUpScheduled,
          refundAmount: result.refundAmount,
          nextSteps: result.nextSteps,
          callAttempts: result.additionalData?.callAttempts || [],
          communicationsSent: true,
        },
        message: `Doctor consultation completed: ${result.verdict}`,
        timestamp: new Date().toISOString(),
        consultationType: ConsultationType.DOCTOR,
      };

      this.logger.log(
        `Doctor consultation completed for ticket: ${ticketId}, verdict: ${result.verdict}`,
      );

      // Use 201 Created for successful resource creation
      throw new HttpException(response, HttpStatus.CREATED);
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }

      this.logger.error(
        `Error in doctor consultation for ticket ${ticketId}:`,
        error,
      );

      if (error.status === HttpStatus.NOT_FOUND) {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket not found or not assigned to doctor',
            error: error.message,
            timestamp: new Date().toISOString(),
            ticketId,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      if (error.status === HttpStatus.BAD_REQUEST) {
        throw new HttpException(
          {
            success: false,
            message: 'Invalid consultation request',
            error: error.message,
            timestamp: new Date().toISOString(),
            ticketId,
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      throw new HttpException(
        {
          success: false,
          message: 'Error processing doctor consultation',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get eligibility checklist for doctor review
   * GET /doctor/checklist/:ticketId
   */
  @Get('checklist/:ticketId')
  async getEligibilityChecklist(
    @Param('ticketId') ticketId: string,
    @Query() requestDto: EligibilityChecklistRequestDto,
  ): Promise<EligibilityChecklistResponseDto> {
    this.logger.log(`Eligibility checklist request for ticket: ${ticketId}`);

    try {
      if (!ticketId || ticketId.trim() === '') {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket ID is required',
            error: 'Invalid ticket ID provided',
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const checklist =
        await this.doctorService.getEligibilityChecklist(ticketId);

      const response: EligibilityChecklistResponseDto = {
        success: true,
        data: {
          ...checklist,
          riskFactors: requestDto.includeRiskAssessment
            ? ['sample_risk']
            : undefined,
          detailedAnalysis: requestDto.includeDetailedAnalysis
            ? { summary: 'Detailed analysis' }
            : undefined,
        },
        message: `Eligibility checklist retrieved for ticket ${ticketId}`,
        timestamp: new Date().toISOString(),
      };

      this.logger.log(
        `Eligibility checklist retrieved for ticket: ${ticketId}, eligible: ${checklist.overallEligible}`,
      );
      return response;
    } catch (error) {
      this.logger.error(
        `Error getting eligibility checklist for ticket ${ticketId}:`,
        error,
      );

      if (error.status === HttpStatus.NOT_FOUND) {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket not found',
            error: error.message,
            timestamp: new Date().toISOString(),
            ticketId,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      throw new HttpException(
        {
          success: false,
        message: 'Error getting eligibility checklist',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get ticket summary with AI insights
   * GET /doctor/summary/:ticketId
   */
  @Get('summary/:ticketId')
  async getTicketSummary(
    @Param('ticketId') ticketId: string,
    @Query() requestDto: TicketSummaryRequestDto,
  ): Promise<TicketSummaryResponseDto> {
    this.logger.log(`Ticket summary request for ticket: ${ticketId}`);

    try {
      if (!ticketId || ticketId.trim() === '') {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket ID is required',
            error: 'Invalid ticket ID provided',
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const summary = await this.doctorService.generateTicketSummary(ticketId);

      const response: TicketSummaryResponseDto = {
        success: true,
        data: {
          ...summary,
          aiInsights: requestDto.includeAIInsights
            ? summary.aiInsights
            : undefined,
          complexity: this.calculateComplexity(summary),
          confidence: this.calculateConfidence(summary),
        },
        message: `Ticket summary generated for ${ticketId}`,
        timestamp: new Date().toISOString(),
      };

      this.logger.log(`Ticket summary generated for ticket: ${ticketId}`);
      return response;
    } catch (error) {
      this.logger.error(
        `Error generating ticket summary for ticket ${ticketId}:`,
        error,
      );

      if (error.status === HttpStatus.NOT_FOUND) {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket not found',
            error: error.message,
            timestamp: new Date().toISOString(),
            ticketId,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      throw new HttpException(
        {
          success: false,
          message: 'Error generating ticket summary',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Validate doctor verdict against business rules
   * POST /doctor/validate-verdict
   */
  @Post('validate-verdict')
  async validateVerdict(
    @Body() validateVerdictDto: ValidateVerdictDto,
  ): Promise<ValidationResultResponseDto> {
    const { ticketId, verdict } = validateVerdictDto;
    this.logger.log(
      `Verdict validation request for ticket: ${ticketId}, verdict: ${verdict}`,
    );

    try {
      const validationResult = await this.doctorService.validateVerdict(
        ticketId,
        verdict,
        validateVerdictDto.overrideBusinessRules,
      );

      const response: ValidationResultResponseDto = {
        success: true,
        data: {
          ...validationResult,
          recommendations: this.generateRecommendations(validationResult),
          confidence: this.calculateValidationConfidence(validationResult),
        },
        message: validationResult.valid
          ? 'Verdict validation successful'
          : 'Verdict validation failed - see errors',
        timestamp: new Date().toISOString(),
      };

      this.logger.log(
        `Verdict validation completed for ticket: ${ticketId}, valid: ${validationResult.valid}`,
      );
      return response;
    } catch (error) {
      this.logger.error(
        `Error validating verdict for ticket ${ticketId}:`,
        error,
      );

      if (error.status === HttpStatus.NOT_FOUND) {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket not found',
            error: error.message,
            timestamp: new Date().toISOString(),
            ticketId,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      throw new HttpException(
        {
          success: false,
          message: 'Error validating verdict',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get consultation history for a ticket
   * GET /doctor/history/:ticketId
   */
  @Get('history/:ticketId')
  async getConsultationHistory(@Param('ticketId') ticketId: string) {
    this.logger.log(`Consultation history request for ticket: ${ticketId}`);

    try {
      if (!ticketId || ticketId.trim() === '') {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket ID is required',
            error: 'Invalid ticket ID provided',
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      const history = await this.doctorService.getConsultationHistory(ticketId);

      return {
        success: true,
        data: {
          ticketId,
          consultations: history,
          totalConsultations: history.length,
          latestConsultation:
            history.length > 0 ? history[history.length - 1] : null,
        },
        message: `Retrieved ${history.length} consultation records for ticket ${ticketId}`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Error getting consultation history for ticket ${ticketId}:`,
        error,
      );

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving consultation history',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * List all doctor consultations with filtering
   * GET /doctor/consultations
   */
  @Get('consultations')
  async listConsultations(@Query() queryDto: DoctorConsultationQueryDto) {
    this.logger.log('Doctor consultations list request');

    try {
      // This would integrate with a proper repository/database
      // For now, returning mock data structure

      return {
        success: true,
        data: {
          consultations: [],
          pagination: {
            page: queryDto.page || 1,
            limit: queryDto.limit || 10,
            total: 0,
            totalPages: 0,
          },
          filters: {
            ticketId: queryDto.ticketId,
            verdict: queryDto.verdict,
            fromDate: queryDto.fromDate,
            toDate: queryDto.toDate,
            doctorName: queryDto.doctorName,
          },
        },
        message: 'Doctor consultations retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error listing doctor consultations:', error);

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving doctor consultations',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get doctor dashboard statistics
   * GET /doctor/dashboard
   */
  @Get('dashboard')
  async getDashboard() {
    this.logger.log('Doctor dashboard request');

    try {
      // Mock dashboard data - would integrate with actual analytics
      const dashboardData = {
        todayStats: {
          consultationsCompleted: 12,
          pendingConsultations: 8,
          approvalRate: 75.5,
          averageConsultationTime: 18,
        },
        weeklyStats: {
          totalConsultations: 89,
          approvedRefunds: 52,
          rejectedRefunds: 23,
          extraTreatmentPrescribed: 14,
        },
        monthlyTrends: {
          consultationVolume: [45, 52, 48, 61, 58, 67, 72, 89],
          approvalRates: [78.2, 82.1, 75.6, 79.3, 81.7, 77.4, 80.1, 75.5],
        },
        recentActivity: [
          {
            ticketId: 'TKT-001',
            action: 'Consultation Completed',
            verdict: DoctorVerdict.APPROVED,
            timestamp: new Date().toISOString(),
          },
          {
            ticketId: 'TKT-002',
            action: 'Free Kit Prescribed',
            verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
            timestamp: new Date(Date.now() - 3600000).toISOString(),
          },
        ],
      };

      return {
        success: true,
        data: dashboardData,
        message: 'Doctor dashboard data retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error getting doctor dashboard:', error);

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving dashboard data',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // Private helper methods

  private calculateComplexity(summary: any): 'LOW' | 'MEDIUM' | 'HIGH' {
    let complexityScore = 0;

    // Eligibility status
    if (!summary.eligibilityStatus.eligible) complexityScore += 2;

    // Risk factors
    complexityScore += summary.riskFactors.length;

    // Treatment history
    if (summary.treatmentHistory.treatmentDuration > 12) complexityScore += 1;
    if (summary.treatmentHistory.coachCallsCompleted < 2) complexityScore += 1;

    if (complexityScore <= 2) return 'LOW';
    if (complexityScore <= 4) return 'MEDIUM';
    return 'HIGH';
  }

  private calculateConfidence(summary: any): number {
    let confidence = 100;

    // Reduce confidence based on risk factors
    confidence -= summary.riskFactors.length * 10;

    // Adjust based on eligibility
    if (!summary.eligibilityStatus.eligible) confidence -= 20;

    // Adjust based on treatment adherence
    const adherenceRate =
      summary.treatmentHistory.kitsDelivered /
      Math.max(summary.treatmentHistory.kitsOrdered, 1);
    confidence += adherenceRate * 20 - 20;

    return Math.max(0, Math.min(100, confidence));
  }

  private generateRecommendations(validationResult: any): string[] {
    const recommendations: string[] = [];

    if (!validationResult.valid) {
      recommendations.push('Review business rules and eligibility criteria');

      if (validationResult.businessRuleViolations.length > 0) {
        recommendations.push('Consider escalation to senior medical team');
      }
    }

    if (validationResult.warnings.length > 0) {
      recommendations.push('Document detailed justification for verdict');
      recommendations.push('Consider patient communication strategy');
    }

    if (recommendations.length === 0) {
      recommendations.push('Proceed with confidence - all validations passed');
    }

    return recommendations;
  }

  private calculateValidationConfidence(validationResult: any): number {
    let confidence = 100;

    // Reduce confidence for errors and violations
    confidence -= validationResult.errors.length * 25;
    confidence -= validationResult.businessRuleViolations.length * 30;
    confidence -= validationResult.warnings.length * 10;

    return Math.max(0, confidence);
  }
}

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
import { v4 as uuidv4 } from 'uuid';
import { ComplaintsService } from './complaints.service';
import {
  ComplaintsReviewInputDto,
  EscalateTicketDto,
  HandleSpecialCaseDto,
  ComplaintsReviewResponseDto,
  EscalationResponseDto,
  SpecialCaseResponseDto,
  ComplaintsQueryDto,
  EscalationQueryDto,
} from './dto/complaints-review.dto';
import {
  ConsultationType,
  ComplaintsDecision,
  EscalationReason,
  SpecialCaseType,
} from '../common/interfaces/consultation.interface';

/**
 * Complaints Controller implementing comprehensive review and escalation endpoints
 * Following RESTful principles with proper error handling and validation
 * Handles ineligible tickets with human judgment and escalation workflows
 */
@Controller('complaints')
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class ComplaintsController {
  private readonly logger = new Logger(ComplaintsController.name);

  constructor(private readonly complaintsService: ComplaintsService) {}

  /**
   * Review ticket with complaints team decision
   * POST /complaints/review/:ticketId
   */
  @Post('review/:ticketId')
  async reviewTicket(
    @Param('ticketId') ticketId: string,
    @Body() reviewInputDto: ComplaintsReviewInputDto,
  ): Promise<ComplaintsReviewResponseDto> {
    this.logger.log(`Complaints review request for ticket: ${ticketId}`);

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

      const result = await this.complaintsService.reviewTicket(
        ticketId,
        reviewInputDto,
      );

      const response: ComplaintsReviewResponseDto = {
        success: true,
        data: {
          reviewId: result.consultationId,
          ticketId: result.ticketId,
          decision: result.verdict as ComplaintsDecision,
          comments: result.comments,
          escalated: result.escalated,
          escalationLevel: result.escalationLevel,
          freeKitOffered: result.freeKitOffered,
          freeKitDetails: result.freeKitOffered
            ? {
                quantity: reviewInputDto.freeKitOffer?.quantity || 0,
                duration: reviewInputDto.freeKitOffer?.duration || 0,
                type: reviewInputDto.freeKitOffer?.kitType || 'Standard Kit',
                estimatedDelivery: new Date(
                  Date.now() + 7 * 24 * 60 * 60 * 1000,
                ).toISOString(),
              }
            : undefined,
          specialCaseHandling: result.specialCaseHandling,
          customerSatisfactionScore: result.customerSatisfactionScore,
          nextSteps: result.nextSteps,
          timeline: {
            reviewed: new Date().toISOString(),
            nextAction: this.calculateNextActionDate(
              result.verdict as ComplaintsDecision,
            ).toISOString(),
            expectedResolution: this.calculateResolutionDate(
              result.verdict as ComplaintsDecision,
              result.escalated,
            ).toISOString(),
          },
          communicationsSent: true,
        },
        message: `Complaints review completed: ${result.verdict}`,
        timestamp: new Date().toISOString(),
        consultationType: ConsultationType.COMPLAINTS,
      };

      this.logger.log(
        `Complaints review completed for ticket: ${ticketId}, decision: ${result.verdict}`,
      );

      // Return 201 Created for successful resource creation
      throw new HttpException(response, HttpStatus.CREATED);
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }

      this.logger.error(
        `Error in complaints review for ticket ${ticketId}:`,
        error,
      );

      if (error.status === HttpStatus.NOT_FOUND) {
        throw new HttpException(
          {
            success: false,
            message: 'Ticket not found or not assigned to complaints team',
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
            message: 'Invalid review request',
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
          message: 'Error processing complaints review',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Escalate ticket to higher authority
   * POST /complaints/escalate
   */
  @Post('escalate')
  async escalateTicket(
    @Body() escalateTicketDto: EscalateTicketDto,
  ): Promise<EscalationResponseDto> {
    const { ticketId, escalationReason } = escalateTicketDto;
    this.logger.log(
      `Ticket escalation request for ticket: ${ticketId}, reason: ${escalationReason}`,
    );

    try {
      const result = await this.complaintsService.escalateTicket(
        ticketId,
        escalationReason,
      );

      const response: EscalationResponseDto = {
        success: true,
        data: {
          escalationId: result.escalationId,
          ticketId: result.ticketId,
          escalatedTo: result.escalatedTo,
          escalationLevel: result.escalationLevel,
          reason: result.reason,
          priority: result.priority,
          deadline: result.deadline,
          status: 'PENDING',
          additionalContext: result.additionalContext,
          timeline: {
            escalated: new Date().toISOString(),
            expectedResolution: result.deadline.toISOString(),
          },
        },
        message: `Ticket escalated to ${result.escalatedTo} - Level ${result.escalationLevel}`,
        timestamp: new Date().toISOString(),
      };

      this.logger.log(
        `Ticket escalated: ${ticketId}, level: ${result.escalationLevel}`,
      );

      // Return 201 Created for successful escalation
      throw new HttpException(response, HttpStatus.CREATED);
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }

      this.logger.error(`Error escalating ticket ${ticketId}:`, error);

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
          message: 'Error escalating ticket',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Handle special case designation
   * POST /complaints/special-case
   */
  @Post('special-case')
  async handleSpecialCase(
    @Body() handleSpecialCaseDto: HandleSpecialCaseDto,
  ): Promise<SpecialCaseResponseDto> {
    const { ticketId, caseType } = handleSpecialCaseDto;
    this.logger.log(
      `Special case handling request for ticket: ${ticketId}, type: ${caseType}`,
    );

    try {
      const result = await this.complaintsService.handleSpecialCase(
        ticketId,
        caseType,
      );

      const response: SpecialCaseResponseDto = {
        success: true,
        data: {
          caseId: uuidv4(),
          ticketId: result.ticketId,
          caseType: result.caseType,
          specialInstructions: result.specialInstructions,
          escalationRequired: result.escalationRequired,
          immediateActions: result.immediateActions,
          restrictions: result.restrictions,
          legalReviewRequired: handleSpecialCaseDto.requiresLegalReview,
          legalTeamContact: handleSpecialCaseDto.legalTeamContact,
          status: result.escalationRequired ? 'ESCALATED' : 'ACTIVE',
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString(),
        },
        message: `Special case handled: ${caseType}`,
        timestamp: new Date().toISOString(),
      };

      this.logger.log(
        `Special case handled for ticket: ${ticketId}, type: ${caseType}`,
      );

      // Return 201 Created for successful special case creation
      throw new HttpException(response, HttpStatus.CREATED);
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }

      this.logger.error(
        `Error handling special case for ticket ${ticketId}:`,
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
          message: 'Error handling special case',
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
   * GET /complaints/history/:ticketId
   */
  @Get('history/:ticketId')
  async getConsultationHistory(@Param('ticketId') ticketId: string) {
    this.logger.log(`Complaints history request for ticket: ${ticketId}`);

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

      const history =
        await this.complaintsService.getConsultationHistory(ticketId);

      return {
        success: true,
        data: {
          ticketId,
          consultations: history,
          totalReviews: history.length,
          latestReview: history.length > 0 ? history[history.length - 1] : null,
          reviewSummary: {
            decisions: this.summarizeDecisions(history),
            escalations: history.filter(
              (h) => h.verdict === ComplaintsDecision.ESCALATE_TO_SENIOR,
            ).length,
            averageResolutionTime: this.calculateAverageResolutionTime(history),
          },
        },
        message: `Retrieved ${history.length} complaints reviews for ticket ${ticketId}`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Error getting complaints history for ticket ${ticketId}:`,
        error,
      );

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving complaints history',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * List complaints reviews with filtering
   * GET /complaints/reviews
   */
  @Get('reviews')
  async listComplaintsReviews(@Query() queryDto: ComplaintsQueryDto) {
    this.logger.log('Complaints reviews list request');

    try {
      // This would integrate with a proper repository/database
      // For now, returning mock data structure

      return {
        success: true,
        data: {
          reviews: [],
          pagination: {
            page: queryDto.page || 1,
            limit: queryDto.limit || 10,
            total: 0,
            totalPages: 0,
          },
          filters: {
            ticketId: queryDto.ticketId,
            decision: queryDto.decision,
            fromDate: queryDto.fromDate,
            toDate: queryDto.toDate,
            agentName: queryDto.agentName,
            escalated: queryDto.escalated,
            escalationReason: queryDto.escalationReason,
          },
          summary: {
            totalReviews: 0,
            approvedRefunds: 0,
            rejectedRequests: 0,
            freeKitsProvided: 0,
            escalatedCases: 0,
            averageSatisfactionScore: 0,
          },
        },
        message: 'Complaints reviews retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error listing complaints reviews:', error);

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving complaints reviews',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * List escalations with filtering
   * GET /complaints/escalations
   */
  @Get('escalations')
  async listEscalations(@Query() queryDto: EscalationQueryDto) {
    this.logger.log('Escalations list request');

    try {
      return {
        success: true,
        data: {
          escalations: [],
          pagination: {
            page: queryDto.page || 1,
            limit: queryDto.limit || 10,
            total: 0,
            totalPages: 0,
          },
          filters: {
            ticketId: queryDto.ticketId,
            reason: queryDto.reason,
            priority: queryDto.priority,
            status: queryDto.status,
            escalatedTo: queryDto.escalatedTo,
            fromDate: queryDto.fromDate,
            toDate: queryDto.toDate,
          },
          summary: {
            totalEscalations: 0,
            pendingEscalations: 0,
            resolvedEscalations: 0,
            urgentEscalations: 0,
            averageResolutionTime: '2.5 hours',
          },
        },
        message: 'Escalations retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error listing escalations:', error);

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving escalations',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get complaints dashboard statistics
   * GET /complaints/dashboard
   */
  @Get('dashboard')
  async getDashboard() {
    this.logger.log('Complaints dashboard request');

    try {
      const dashboardData = {
        todayStats: {
          reviewsCompleted: 18,
          pendingReviews: 12,
          escalationsCreated: 4,
          averageResolutionTime: '1.8 hours',
        },
        weeklyStats: {
          totalReviews: 126,
          approvedRefunds: 23,
          rejectedRequests: 45,
          freeKitsProvided: 38,
          escalatedCases: 20,
        },
        decisionBreakdown: {
          [ComplaintsDecision.APPROVE_REFUND]: 18,
          [ComplaintsDecision.REJECT]: 36,
          [ComplaintsDecision.PROVIDE_FREE_KIT]: 30,
          [ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT]: 12,
          [ComplaintsDecision.ESCALATE_TO_SENIOR]: 16,
        },
        escalationBreakdown: {
          [EscalationReason.LEGAL_THREAT]: 3,
          [EscalationReason.VIP_CUSTOMER]: 5,
          [EscalationReason.COMPLEX_CASE]: 8,
          [EscalationReason.POLICY_EXCEPTION]: 2,
          [EscalationReason.CUSTOMER_DISSATISFACTION]: 7,
        },
        satisfactionTrends: {
          weeklyAverages: [3.2, 3.4, 3.1, 3.6, 3.5, 3.3, 3.7],
          monthlyAverage: 3.4,
          improvementRate: 0.15,
        },
        recentActivity: [
          {
            ticketId: 'TKT-101',
            action: 'Free Kit Approved',
            decision: ComplaintsDecision.PROVIDE_FREE_KIT,
            timestamp: new Date().toISOString(),
          },
          {
            ticketId: 'TKT-102',
            action: 'Escalated to Legal',
            decision: ComplaintsDecision.ESCALATE_TO_SENIOR,
            timestamp: new Date(Date.now() - 1800000).toISOString(),
          },
        ],
      };

      return {
        success: true,
        data: dashboardData,
        message: 'Complaints dashboard data retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error getting complaints dashboard:', error);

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

  /**
   * Get special cases list
   * GET /complaints/special-cases
   */
  @Get('special-cases')
  async getSpecialCases(
    @Query('status') status?: 'ACTIVE' | 'RESOLVED' | 'ESCALATED',
    @Query('caseType') caseType?: SpecialCaseType,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
  ) {
    this.logger.log('Special cases list request');

    try {
      return {
        success: true,
        data: {
          specialCases: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
          },
          filters: {
            status,
            caseType,
          },
          summary: {
            totalCases: 0,
            activeCases: 0,
            resolvedCases: 0,
            escalatedCases: 0,
            caseTypeBreakdown: {
              [SpecialCaseType.LEGAL_THREAT]: 0,
              [SpecialCaseType.VIP_CUSTOMER]: 0,
              [SpecialCaseType.MEDIA_ATTENTION]: 0,
              [SpecialCaseType.REGULATORY_COMPLAINT]: 0,
            },
          },
        },
        message: 'Special cases retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error getting special cases:', error);

      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving special cases',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // Private helper methods

  private calculateNextActionDate(decision: ComplaintsDecision): Date {
    const hoursMap: Record<ComplaintsDecision, number> = {
      [ComplaintsDecision.APPROVE_REFUND]: 24,
      [ComplaintsDecision.REJECT]: 1,
      [ComplaintsDecision.PROVIDE_FREE_KIT]: 48,
      [ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT]: 8,
      [ComplaintsDecision.ESCALATE_TO_SENIOR]: 4,
    };

    const hours = hoursMap[decision] || 24;
    return new Date(Date.now() + hours * 60 * 60 * 1000);
  }

  private calculateResolutionDate(
    decision: ComplaintsDecision,
    escalated: boolean,
  ): Date {
    let baseDays = 1;

    switch (decision) {
      case ComplaintsDecision.APPROVE_REFUND:
        baseDays = escalated ? 5 : 3;
        break;
      case ComplaintsDecision.REJECT:
        baseDays = 1;
        break;
      case ComplaintsDecision.PROVIDE_FREE_KIT:
        baseDays = 7;
        break;
      case ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT:
        baseDays = 3;
        break;
      case ComplaintsDecision.ESCALATE_TO_SENIOR:
        baseDays = 7;
        break;
    }

    return new Date(Date.now() + baseDays * 24 * 60 * 60 * 1000);
  }

  private summarizeDecisions(history: any[]): Record<string, number> {
    const summary: Record<string, number> = {};

    history.forEach((record) => {
      const decision = record.verdict as string;
      summary[decision] = (summary[decision] || 0) + 1;
    });

    return summary;
  }

  private calculateAverageResolutionTime(history: any[]): string {
    if (history.length === 0) return '0 hours';

    const completedConsultations = history.filter(
      (h) => h.endTime && h.startTime,
    );
    if (completedConsultations.length === 0) return '0 hours';

    const totalTime = completedConsultations.reduce((sum, record) => {
      const duration =
        new Date(record.endTime).getTime() -
        new Date(record.startTime).getTime();
      return sum + duration;
    }, 0);

    const averageHours =
      Math.round(
        (totalTime / (completedConsultations.length * 1000 * 60 * 60)) * 10,
      ) / 10;
    return `${averageHours} hours`;
  }
}

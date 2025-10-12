import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  IDoctorConsultationService,
  ConsultationType,
  DoctorVerdict,
  CallAttemptStatus,
  NotificationType,
  DoctorConsultationInput,
  DoctorConsultationResult,
  EligibilityChecklist,
  TicketSummary,
  ValidationResult,
  ConsultationRecord,
  CallAttempt,
  ConsultationResult,
  ConsultationContext,
  IConsultationStrategy,
} from '../common/interfaces/consultation.interface';
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';

/**
 * Doctor Service implementing comprehensive consultation workflow
 * Following Single Responsibility Principle - handles only doctor-related consultations
 * Implements Dependency Inversion - depends on abstractions, not concretions
 */
@Injectable()
export class DoctorService implements IDoctorConsultationService {
  private readonly logger = new Logger(DoctorService.name);
  private readonly consultationStrategies: Map<string, IConsultationStrategy> =
    new Map();
  private readonly consultationRecords: Map<string, ConsultationRecord> =
    new Map();
  private readonly callAttempts: Map<string, CallAttempt[]> = new Map();

  constructor(
    private readonly ticketsService: TicketsService,
    private readonly eligibilityService: EligibilityService,
    private readonly communicationsService: CommunicationsService,
  ) {
    this.initializeConsultationStrategies();
  }

  /**
   * Initialize consultation strategies following Strategy Pattern
   * Each strategy handles different types of consultation scenarios
   */
  private initializeConsultationStrategies(): void {
    this.consultationStrategies.set(
      'standard',
      new StandardConsultationStrategy(),
    );
    this.consultationStrategies.set(
      'complex',
      new ComplexCaseConsultationStrategy(),
    );
    this.consultationStrategies.set(
      'followUp',
      new FollowUpConsultationStrategy(),
    );
    this.consultationStrategies.set(
      'highRisk',
      new HighRiskConsultationStrategy(),
    );
  }

  /**
   * Process a consultation for a given ticket
   * Entry point that orchestrates the entire consultation process
   */
  async processConsultation(
    ticketId: string,
    consultationData: any,
  ): Promise<ConsultationResult> {
    this.logger.log(`Processing consultation for ticket: ${ticketId}`);

    try {
      // Validate ticket exists and is assigned to doctor
      const ticket = await this.ticketsService.getTicketById(ticketId);
      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      if (ticket.assignedTo !== 'DOCTOR') {
        throw new BadRequestException(
          `Ticket ${ticketId} is not assigned to doctor`,
        );
      }

      // Get consultation context
      const context = await this.buildConsultationContext(
        ticketId,
        consultationData,
      );

      // Select appropriate strategy
      const strategy = this.selectConsultationStrategy(context);

      // Execute consultation
      const result = await strategy.execute(context);

      // Record consultation
      await this.recordConsultation(ticketId, result, consultationData);

      // Update ticket status
      await this.updateTicketAfterConsultation(ticketId, result);

      // Send notifications
      await this.sendConsultationNotifications(ticketId, result);

      this.logger.log(
        `Consultation completed for ticket: ${ticketId}, verdict: ${result.verdict}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `Error processing consultation for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Simulate doctor consultation with realistic business logic
   * Core method that implements the doctor's decision-making process
   */
  async simulateConsultation(
    ticketId: string,
    doctorInput?: DoctorConsultationInput,
  ): Promise<DoctorConsultationResult> {
    this.logger.log(`Simulating doctor consultation for ticket: ${ticketId}`);

    try {
      const consultationId = uuidv4();
      const ticket = await this.ticketsService.getTicketById(ticketId);

      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Get eligibility checklist
      const eligibilityChecklist = await this.getEligibilityChecklist(ticketId);

      // Generate ticket summary with AI-like insights
      const ticketSummary = await this.generateTicketSummary(ticketId);

      // Simulate call attempts
      const callAttempts = await this.simulateCallAttempts(ticketId);

      // Apply business logic to determine verdict
      const verdict =
        doctorInput?.verdict ||
        (await this.calculateDoctorVerdict(
          eligibilityChecklist,
          ticketSummary,
          ticket,
        ));

      // Validate verdict against business rules
      const validationResult = await this.validateVerdict(ticketId, verdict);

      if (
        !validationResult.valid &&
        !doctorInput?.comments?.includes('OVERRIDE')
      ) {
        throw new BadRequestException(
          `Verdict validation failed: ${validationResult.errors.join(', ')}`,
        );
      }

      // Calculate refund amount based on verdict
      const refundAmount =
        verdict === DoctorVerdict.APPROVED
          ? await this.calculateRefundAmount(ticket.userId)
          : verdict === DoctorVerdict.REJECTED
          ? 0
          : undefined;

      // Handle free kit prescription
      const freeKitDetails = await this.handleFreeKitPrescription(
        verdict,
        doctorInput,
        ticketSummary,
      );

      // Generate next steps
      const nextSteps = this.generateNextSteps(
        verdict,
        eligibilityChecklist,
        freeKitDetails,
      );

      const result: DoctorConsultationResult = {
        ticketId,
        consultationType: ConsultationType.DOCTOR,
        verdict,
        comments:
          doctorInput?.comments ||
          this.generateDoctorComments(verdict, ticketSummary),
        nextSteps,
        timestamp: new Date(),
        consultationId,
        eligibilityChecklist,
        freeKitPrescribed: !!freeKitDetails,
        freeKitDetails,
        followUpScheduled: doctorInput?.followUpRequired || false,
        refundAmount,
        additionalData: {
          callAttempts,
          ticketSummary,
          validationResult,
        },
      };

      // Record consultation in history
      await this.recordConsultation(ticketId, result, doctorInput);

      this.logger.log(
        `Doctor consultation simulated for ticket: ${ticketId}, verdict: ${verdict}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `Error simulating doctor consultation for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Get eligibility checklist for doctor review
   * Provides comprehensive eligibility assessment for medical decision-making
   */
  async getEligibilityChecklist(
    ticketId: string,
  ): Promise<EligibilityChecklist> {
    this.logger.log(`Getting eligibility checklist for ticket: ${ticketId}`);

    try {
      const ticket = await this.ticketsService.getTicketById(ticketId);
      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Get eligibility assessment from eligibility service
      const eligibilityResult = await this.eligibilityService.checkEligibility(
        ticket.userId,
      );

      // Build comprehensive checklist
      const checklist: EligibilityChecklist = {
        ticketId,
        userId: ticket.userId,
        criteria: {
          noPreviousRefund:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'PREVIOUS_REFUND',
            )?.passed || false,
          kitsCompleted:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'KIT_REQUIREMENTS',
            )?.passed || false,
          deliveryTimeframes:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'DELIVERY_TIMEFRAMES',
            )?.passed || false,
          coachCalls:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'COACH_CALLS',
            )?.passed || false,
          ticketTiming:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'TICKET_TIMING',
            )?.passed || false,
          kitValidation:
            eligibilityResult.ruleResults.find(
              (r) => r.ruleName === 'KIT_VALIDATION',
            )?.passed || false,
        },
        details: {
          totalKitsPurchased: eligibilityResult.context.deliveredKitCount,
          requiredKits: eligibilityResult.context.requiredKitCount,
          coachCallsCompleted: eligibilityResult.context.coachCallCount,
          requiredCoachCalls: 3, // Default required coach calls
          ticketRaisedWithinWindow:
            eligibilityResult.context.daysSinceLastOrder <= 30,
          daysFromLastKit: eligibilityResult.context.daysSinceLastOrder,
        },
        overallEligible: eligibilityResult.isEligible,
        reasons: eligibilityResult.ineligibilityReasons,
      };

      this.logger.log(
        `Eligibility checklist generated for ticket: ${ticketId}, eligible: ${checklist.overallEligible}`,
      );
      return checklist;
    } catch (error) {
      this.logger.error(
        `Error getting eligibility checklist for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Generate AI-like summary of ticket for doctor
   * Provides intelligent insights to aid in medical decision-making
   */
  async generateTicketSummary(ticketId: string): Promise<TicketSummary> {
    this.logger.log(`Generating ticket summary for ticket: ${ticketId}`);

    try {
      const ticket = await this.ticketsService.getTicketById(ticketId);
      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Get user details and treatment history (mocked for demo)
      const userDetails = await this.getUserDetails(ticket.userId);
      const treatmentHistory = await this.getTreatmentHistory(ticket.userId);
      const eligibilityResult = await this.eligibilityService.checkEligibility(
        ticket.userId,
      );

      // Generate AI-like insights
      const aiInsights = this.generateAIInsights(
        userDetails,
        treatmentHistory,
        eligibilityResult,
      );
      const riskFactors = this.identifyRiskFactors(
        userDetails,
        treatmentHistory,
      );
      const recommendedAction = this.generateRecommendedAction(
        eligibilityResult,
        riskFactors,
      );

      const summary: TicketSummary = {
        ticketId,
        customerInfo: {
          userId: ticket.userId,
          name: userDetails.name,
          treatmentDuration: treatmentHistory.treatmentDuration,
          totalOrderValue: treatmentHistory.totalOrderValue,
        },
        treatmentHistory: {
          kitsOrdered: treatmentHistory.kitsOrdered,
          kitsDelivered: treatmentHistory.kitsDelivered,
          coachCallsCompleted: treatmentHistory.coachCallsCompleted,
          treatmentStartDate: treatmentHistory.treatmentStartDate,
          lastKitOrderDate: treatmentHistory.lastKitOrderDate,
        },
        eligibilityStatus: {
          category: eligibilityResult.category,
          eligible: eligibilityResult.isEligible,
          reasons: eligibilityResult.ineligibilityReasons,
        },
        aiInsights,
        riskFactors,
        recommendedAction,
      };

      this.logger.log(`Ticket summary generated for ticket: ${ticketId}`);
      return summary;
    } catch (error) {
      this.logger.error(
        `Error generating ticket summary for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Validate doctor verdict with business rules
   * Ensures medical decisions comply with business policies
   */
  async validateVerdict(
    ticketId: string,
    verdict: DoctorVerdict,
    overrideBusinessRules?: boolean,
  ): Promise<ValidationResult> {
    this.logger.log(
      `Validating doctor verdict for ticket: ${ticketId}, verdict: ${verdict}`,
    );

    const errors: string[] = [];
    const warnings: string[] = [];
    const businessRuleViolations: string[] = [];

    try {
      const ticket = await this.ticketsService.getTicketById(ticketId);
      const eligibilityChecklist = await this.getEligibilityChecklist(ticketId);

      // Business rule validations
      if (
        verdict === DoctorVerdict.APPROVED &&
        !eligibilityChecklist.overallEligible &&
        !overrideBusinessRules
      ) {
        businessRuleViolations.push(
          'Cannot approve refund for ineligible customer without override',
        );
      }

      if (
        verdict === DoctorVerdict.REJECTED &&
        eligibilityChecklist.overallEligible
      ) {
        warnings.push(
          'Rejecting eligible customer - requires detailed justification',
        );
      }

      if (
        verdict === DoctorVerdict.EXTRA_TREATMENT_NEEDED &&
        eligibilityChecklist.details.daysFromLastKit > 180
      ) {
        warnings.push(
          'Prescribing extra treatment after 6+ months may not be effective',
        );
      }

      // Check for conflicting previous decisions
      const previousConsultations = await this.getConsultationHistory(ticketId);
      if (previousConsultations.length > 0) {
        const lastConsultation =
          previousConsultations[previousConsultations.length - 1];
        if (
          lastConsultation.verdict === DoctorVerdict.APPROVED &&
          verdict === DoctorVerdict.REJECTED
        ) {
          businessRuleViolations.push(
            'Cannot reject after previous approval without escalation',
          );
        }
      }

      const validationResult: ValidationResult = {
        valid: errors.length === 0 && businessRuleViolations.length === 0,
        errors,
        warnings,
        businessRuleViolations,
      };

      this.logger.log(
        `Verdict validation completed for ticket: ${ticketId}, valid: ${validationResult.valid}`,
      );
      return validationResult;
    } catch (error) {
      this.logger.error(
        `Error validating verdict for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Get consultation history for a ticket
   * Provides historical context for decision-making
   */
  async getConsultationHistory(
    ticketId: string,
  ): Promise<ConsultationRecord[]> {
    this.logger.log(`Getting consultation history for ticket: ${ticketId}`);

    const consultations = Array.from(this.consultationRecords.values())
      .filter((record) => record.ticketId === ticketId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    this.logger.log(
      `Retrieved ${consultations.length} consultation records for ticket: ${ticketId}`,
    );
    return consultations;
  }

  // Private helper methods implementing business logic

  private async buildConsultationContext(
    ticketId: string,
    consultationData: any,
  ): Promise<ConsultationContext> {
    const ticket = await this.ticketsService.getTicketById(ticketId);
    const eligibilityInfo = await this.getEligibilityChecklist(ticketId);
    const customerHistory = await this.getTreatmentHistory(ticket.userId);

    return {
      ticket,
      eligibilityInfo,
      customerHistory,
      specialFlags: this.identifySpecialFlags(ticket, eligibilityInfo),
      consultationType: ConsultationType.DOCTOR,
      inputData: consultationData,
    };
  }

  private selectConsultationStrategy(
    context: ConsultationContext,
  ): IConsultationStrategy {
    // Strategy selection logic based on consultation complexity
    for (const [name, strategy] of this.consultationStrategies.entries()) {
      if (strategy.canHandle(context)) {
        this.logger.log(`Selected consultation strategy: ${name}`);
        return strategy;
      }
    }

    // Default to standard strategy
    return this.consultationStrategies.get('standard')!;
  }

  private async simulateCallAttempts(ticketId: string): Promise<CallAttempt[]> {
    const attempts: CallAttempt[] = [];
    const maxAttempts = 3;

    for (let i = 1; i <= maxAttempts; i++) {
      const attempt: CallAttempt = {
        id: uuidv4(),
        attemptNumber: i,
        scheduledTime: new Date(Date.now() + i * 15 * 60 * 1000), // 15 minutes apart
        status: this.simulateCallOutcome(i),
        duration:
          this.simulateCallOutcome(i) === CallAttemptStatus.COMPLETED
            ? Math.floor(Math.random() * 20) + 10
            : undefined, // 10-30 minutes
        createdAt: new Date(),
      };

      if (attempt.status === CallAttemptStatus.COMPLETED) {
        attempt.notes = 'Customer connected, consultation completed';
        attempt.outcome = 'Successful consultation';
        attempts.push(attempt);
        break;
      } else if (attempt.status === CallAttemptStatus.MISSED) {
        attempt.notes = `Attempt ${i} - Customer did not answer`;
        attempt.outcome = 'No response';
      }

      attempts.push(attempt);
    }

    this.callAttempts.set(ticketId, attempts);
    return attempts;
  }

  private simulateCallOutcome(attemptNumber: number): CallAttemptStatus {
    // Higher success rate on later attempts (realistic behavior)
    const successRates = [0.3, 0.6, 0.8];
    const random = Math.random();

    return random < successRates[attemptNumber - 1]
      ? CallAttemptStatus.COMPLETED
      : CallAttemptStatus.MISSED;
  }

  private async calculateDoctorVerdict(
    eligibilityChecklist: EligibilityChecklist,
    ticketSummary: TicketSummary,
    ticket: any,
  ): Promise<DoctorVerdict> {
    // For ineligible cases without doctor input, require further consultation
    if (!eligibilityChecklist.overallEligible) {
      return DoctorVerdict.REQUIRES_FURTHER_CONSULTATION;
    }

    // Sophisticated verdict calculation based on multiple factors
    let score = 0;

    // Eligibility contributes 40% to decision
    if (eligibilityChecklist.overallEligible) score += 40;

    // Treatment adherence contributes 30%
    const adherenceScore = this.calculateAdherenceScore(ticketSummary);
    score += adherenceScore * 0.3;

    // Risk factors contribute 20%
    const riskScore = this.calculateRiskScore(ticketSummary.riskFactors);
    score += riskScore * 0.2;

    // Customer satisfaction and engagement contribute 10%
    const engagementScore = this.calculateEngagementScore(ticketSummary);
    score += engagementScore * 0.1;

    // Decision thresholds
    if (score >= 75) return DoctorVerdict.APPROVED;
    if (score >= 50) return DoctorVerdict.EXTRA_TREATMENT_NEEDED;
    if (score >= 25) return DoctorVerdict.REQUIRES_FURTHER_CONSULTATION;
    return DoctorVerdict.REJECTED;
  }

  private calculateAdherenceScore(ticketSummary: TicketSummary): number {
    const { kitsOrdered, kitsDelivered, coachCallsCompleted } =
      ticketSummary.treatmentHistory;

    const kitAdherence = kitsDelivered / Math.max(kitsOrdered, 1);
    const callAdherence = coachCallsCompleted / 3; // Assuming 3 is the minimum

    return Math.min(100, (kitAdherence * 0.7 + callAdherence * 0.3) * 100);
  }

  private calculateRiskScore(riskFactors: string[]): number {
    const riskWeights: Record<string, number> = {
      multiple_refund_requests: -30,
      poor_communication: -20,
      inconsistent_treatment: -25,
      recent_complaint: -15,
      positive_feedback: 20,
      treatment_completion: 25,
    };

    let totalRisk = 100;
    riskFactors.forEach((factor) => {
      totalRisk += riskWeights[factor] || 0;
    });

    return Math.max(0, Math.min(100, totalRisk));
  }

  private calculateEngagementScore(ticketSummary: TicketSummary): number {
    // Mock engagement calculation
    return Math.floor(Math.random() * 100);
  }

  private async calculateRefundAmount(userId: string): Promise<number> {
    // Mock refund calculation - should integrate with finance service
    const treatmentHistory = await this.getTreatmentHistory(userId);
    return Math.floor(treatmentHistory.totalOrderValue * 0.8); // 80% refund policy
  }

  private async handleFreeKitPrescription(
    verdict: DoctorVerdict,
    doctorInput?: DoctorConsultationInput,
    ticketSummary?: TicketSummary,
  ): Promise<any> {
    if (
      verdict !== DoctorVerdict.EXTRA_TREATMENT_NEEDED &&
      !doctorInput?.prescribeFreeKit
    ) {
      return undefined;
    }

    const quantity = doctorInput?.freeKitQuantity || 2;
    const duration = Math.min(6, quantity * 2); // 2 months per kit

    return {
      quantity,
      type: 'Hair Growth Enhancement Kit',
      duration,
      estimatedDelivery: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    };
  }

  private generateNextSteps(
    verdict: DoctorVerdict,
    eligibilityChecklist: EligibilityChecklist,
    freeKitDetails?: any,
  ): string[] {
    const steps: string[] = [];

    switch (verdict) {
      case DoctorVerdict.APPROVED:
        steps.push('Process refund through finance team');
        steps.push('Send refund approval notification to customer');
        steps.push('Update ticket status to resolved');
        break;

      case DoctorVerdict.REJECTED:
        steps.push('Send rejection notification with detailed reasons');
        steps.push('Offer alternative solutions if applicable');
        steps.push('Close ticket with rejection status');
        break;

      case DoctorVerdict.EXTRA_TREATMENT_NEEDED:
        steps.push('Process free kit prescription');
        if (freeKitDetails) {
          steps.push(
            `Deliver ${freeKitDetails.quantity} kits for ${freeKitDetails.duration} months`,
          );
        }
        steps.push('Schedule follow-up consultation after treatment');
        break;

      case DoctorVerdict.REQUIRES_FURTHER_CONSULTATION:
        steps.push('Schedule additional consultation with senior doctor');
        steps.push('Gather additional medical history');
        steps.push('Review case in medical board meeting');
        break;
    }

    return steps;
  }

  private generateDoctorComments(
    verdict: DoctorVerdict,
    ticketSummary: TicketSummary,
  ): string {
    const templates: Record<DoctorVerdict, string[]> = {
      [DoctorVerdict.APPROVED]: [
        'Patient meets all eligibility criteria for refund. Treatment protocol was followed appropriately.',
        'Comprehensive review completed. Patient qualifies for full refund per company policy.',
        'Medical assessment confirms eligibility. No contraindications found for refund approval.',
      ],
      [DoctorVerdict.REJECTED]: [
        'Patient does not meet minimum eligibility requirements. Treatment adherence insufficient.',
        'Medical review indicates treatment was not followed as prescribed. Refund not warranted.',
        'Insufficient compliance with treatment protocol. Recommend continued treatment instead.',
      ],
      [DoctorVerdict.EXTRA_TREATMENT_NEEDED]: [
        'Patient shows potential for improvement with additional treatment. Prescribing supplementary kits.',
        'Clinical assessment suggests extended treatment may yield better results before considering refund.',
        'Recommending additional treatment course based on current response patterns.',
      ],
      [DoctorVerdict.REQUIRES_FURTHER_CONSULTATION]: [
        'Complex case requiring additional medical review. Scheduling follow-up consultation.',
        'Case requires specialized assessment. Referring to senior medical team.',
        'Additional consultation needed to make appropriate determination.',
      ],
    };

    const options = templates[verdict];
    return options[Math.floor(Math.random() * options.length)];
  }

  private generateAIInsights(
    userDetails: any,
    treatmentHistory: any,
    eligibilityResult: any,
  ): string[] {
    const insights: string[] = [];

    if (treatmentHistory.treatmentDuration > 12) {
      insights.push('Long-term treatment pattern indicates patient commitment');
    }

    if (treatmentHistory.coachCallsCompleted >= 3) {
      insights.push('Strong engagement with coaching support system');
    }

    if (eligibilityResult.eligible) {
      insights.push('All eligibility criteria satisfied per policy guidelines');
    }

    if (treatmentHistory.kitsDelivered / treatmentHistory.kitsOrdered > 0.8) {
      insights.push('High treatment adherence demonstrated');
    }

    return insights;
  }

  private identifyRiskFactors(
    userDetails: any,
    treatmentHistory: any,
  ): string[] {
    const risks: string[] = [];

    if (treatmentHistory.treatmentDuration < 5) {
      risks.push('insufficient_treatment_duration');
    }

    if (treatmentHistory.coachCallsCompleted < 2) {
      risks.push('low_engagement_with_support');
    }

    // Add more risk factor logic based on business rules
    return risks;
  }

  private generateRecommendedAction(
    eligibilityResult: any,
    riskFactors: string[],
  ): string {
    if (eligibilityResult.eligible && riskFactors.length === 0) {
      return 'APPROVE_REFUND';
    }

    if (!eligibilityResult.eligible) {
      return 'REJECT_WITH_ALTERNATIVE';
    }

    if (riskFactors.includes('insufficient_treatment_duration')) {
      return 'EXTEND_TREATMENT';
    }

    return 'REVIEW_REQUIRED';
  }

  private identifySpecialFlags(ticket: any, eligibilityInfo: any): string[] {
    const flags: string[] = [];

    if (ticket.priority === 'HIGH') {
      flags.push('high_priority');
    }

    if (eligibilityInfo.details.daysFromLastKit < 7) {
      flags.push('recent_order');
    }

    return flags;
  }

  // Mock data methods (replace with actual service calls)
  private async getUserDetails(userId: string): Promise<any> {
    return {
      name: `User ${userId}`,
      email: `user${userId}@example.com`,
      phone: '+919876543210',
      registrationDate: new Date('2023-01-01'),
    };
  }

  private async getTreatmentHistory(userId: string): Promise<any> {
    return {
      treatmentDuration: 8,
      totalOrderValue: 15000,
      kitsOrdered: 8,
      kitsDelivered: 7,
      coachCallsCompleted: 4,
      treatmentStartDate: new Date('2023-06-01'),
      lastKitOrderDate: new Date('2024-02-01'),
    };
  }

  private async recordConsultation(
    ticketId: string,
    result: ConsultationResult,
    consultationData: any,
  ): Promise<void> {
    const record: ConsultationRecord = {
      id: uuidv4(),
      ticketId,
      consultationType: ConsultationType.DOCTOR,
      consultantName: 'Dr. System', // Would be actual doctor in real implementation
      startTime: new Date(),
      endTime: new Date(),
      verdict: result.verdict as DoctorVerdict,
      comments: result.comments,
      callAttempts: this.callAttempts.get(ticketId) || [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.consultationRecords.set(record.id, record);
  }

  private async updateTicketAfterConsultation(
    ticketId: string,
    result: ConsultationResult,
  ): Promise<void> {
    // Update ticket status based on consultation result
    const status = this.mapVerdictToTicketStatus(
      result.verdict as DoctorVerdict,
    );
    await this.ticketsService.updateVerdict(ticketId, {
      doctorVerdict: result.verdict as any,
      doctorComments: result.comments,
      updatedBy: 'DOCTOR',
    });
  }

  private mapVerdictToTicketStatus(verdict: DoctorVerdict): string {
    const statusMap: Record<DoctorVerdict, string> = {
      [DoctorVerdict.APPROVED]: 'APPROVED',
      [DoctorVerdict.REJECTED]: 'REJECTED',
      [DoctorVerdict.EXTRA_TREATMENT_NEEDED]: 'PENDING_TREATMENT',
      [DoctorVerdict.REQUIRES_FURTHER_CONSULTATION]: 'PENDING_REVIEW',
    };

    return statusMap[verdict];
  }

  private async sendConsultationNotifications(
    ticketId: string,
    result: ConsultationResult,
  ): Promise<void> {
    try {
      const ticket = await this.ticketsService.getTicketById(ticketId);
      const notificationType = this.mapVerdictToNotificationType(
        result.verdict as DoctorVerdict,
      );

      // Send appropriate notifications based on verdict
      await this.communicationsService.sendTicketCreatedNotifications(
        ticketId,
        {
          name: 'Customer',
          phoneNumber: '+919876543210', // Should get from user service
          email: 'customer@example.com',
        },
      );

      this.logger.log(
        `Consultation notifications sent for ticket: ${ticketId}`,
      );
    } catch (error) {
      this.logger.error(
        `Error sending consultation notifications for ticket ${ticketId}:`,
        error,
      );
      // Don't throw - notification failure shouldn't fail the consultation
    }
  }

  private mapVerdictToNotificationType(
    verdict: DoctorVerdict,
  ): NotificationType {
    const typeMap: Record<DoctorVerdict, NotificationType> = {
      [DoctorVerdict.APPROVED]: NotificationType.VERDICT_DELIVERED,
      [DoctorVerdict.REJECTED]: NotificationType.VERDICT_DELIVERED,
      [DoctorVerdict.EXTRA_TREATMENT_NEEDED]:
        NotificationType.CONSULTATION_SCHEDULED,
      [DoctorVerdict.REQUIRES_FURTHER_CONSULTATION]:
        NotificationType.CONSULTATION_SCHEDULED,
    };

    return typeMap[verdict];
  }
}

// Consultation Strategy Implementations

/**
 * Standard consultation strategy for typical cases
 */
class StandardConsultationStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    // Standard consultation logic
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.DOCTOR,
      verdict: DoctorVerdict.APPROVED,
      comments: 'Standard consultation completed',
      nextSteps: ['Process refund'],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return (
      context.eligibilityInfo.overallEligible &&
      context.specialFlags.length === 0
    );
  }

  getPriority(): number {
    return 1;
  }
}

/**
 * Complex case consultation strategy
 */
class ComplexCaseConsultationStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.DOCTOR,
      verdict: DoctorVerdict.REQUIRES_FURTHER_CONSULTATION,
      comments: 'Complex case requiring additional review',
      nextSteps: [
        'Schedule senior consultation',
        'Gather additional information',
      ],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return (
      context.specialFlags.includes('high_priority') ||
      !context.eligibilityInfo.overallEligible
    );
  }

  getPriority(): number {
    return 3;
  }
}

/**
 * Follow-up consultation strategy
 */
class FollowUpConsultationStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.DOCTOR,
      verdict: DoctorVerdict.EXTRA_TREATMENT_NEEDED,
      comments: 'Follow-up consultation - prescribing additional treatment',
      nextSteps: ['Prescribe free kits', 'Schedule follow-up'],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return context.inputData?.followUpRequired === true;
  }

  getPriority(): number {
    return 2;
  }
}

/**
 * High-risk consultation strategy
 */
class HighRiskConsultationStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.DOCTOR,
      verdict: DoctorVerdict.REJECTED,
      comments: 'High-risk case - rejection recommended',
      nextSteps: ['Send detailed rejection', 'Offer alternative solutions'],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return context.specialFlags.includes('high_risk');
  }

  getPriority(): number {
    return 4;
  }
}

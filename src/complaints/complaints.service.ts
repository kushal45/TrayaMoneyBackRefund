import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  IComplaintsConsultationService,
  ConsultationType,
  ComplaintsDecision,
  EscalationReason,
  SpecialCaseType,
  ComplaintsReviewInput,
  ComplaintsReviewResult,
  EscalationResult,
  SpecialCaseResult,
  ConsultationRecord,
  ConsultationResult,
  ConsultationContext,
  IConsultationStrategy,
} from '../common/interfaces/consultation.interface';
import { TicketsService } from '../tickets/tickets.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { CommunicationsService } from '../communications/communications.service';
import { ComplaintsVerdict } from 'src/common/enums';

/**
 * Complaints Service implementing comprehensive review and escalation workflow
 * Following Single Responsibility Principle - handles only complaints-related reviews
 * Implements Open/Closed Principle - extensible through strategies and plugins
 */
@Injectable()
export class ComplaintsService implements IComplaintsConsultationService {
  private readonly logger = new Logger(ComplaintsService.name);
  private readonly reviewStrategies: Map<string, IConsultationStrategy> =
    new Map();
  private readonly escalationRecords: Map<string, EscalationResult> = new Map();
  private readonly specialCaseRecords: Map<string, SpecialCaseResult> =
    new Map();
  private readonly consultationRecords: Map<string, ConsultationRecord> =
    new Map();

  // Business rule constants
  private readonly MAX_FREE_KITS = 3;
  private readonly ESCALATION_THRESHOLDS = {
    HIGH_VALUE_CUSTOMER: 25000,
    MULTIPLE_TICKETS: 3,
    LEGAL_THREAT_KEYWORDS: [
      'legal',
      'lawyer',
      'court',
      'lawsuit',
      'consumer court',
    ],
    VIP_INDICATORS: ['influencer', 'celebrity', 'media', 'journalist'],
  };

  constructor(
    private readonly ticketsService: TicketsService,
    private readonly eligibilityService: EligibilityService,
    private readonly communicationsService: CommunicationsService,
  ) {
    this.initializeReviewStrategies();
  }

  /**
   * Initialize review strategies following Strategy Pattern
   * Each strategy handles different types of complaints scenarios
   */
  private initializeReviewStrategies(): void {
    this.reviewStrategies.set('standard', new StandardComplaintsStrategy());
    this.reviewStrategies.set('escalated', new EscalatedComplaintsStrategy());
    this.reviewStrategies.set('vip', new VIPComplaintsStrategy());
    this.reviewStrategies.set('legal', new LegalThreatStrategy());
    this.reviewStrategies.set('compassionate', new CompassionateStrategy());
  }

  /**
   * Process a consultation for a given ticket (base interface method)
   */
  async processConsultation(
    ticketId: string,
    consultationData: any,
  ): Promise<ConsultationResult> {
    this.logger.log(
      `Processing complaints consultation for ticket: ${ticketId}`,
    );

    try {
      const ticket = await this.ticketsService.getTicketById(ticketId);
      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      if (ticket.assignedTo !== 'COMPLAINTS') {
        throw new BadRequestException(
          `Ticket ${ticketId} is not assigned to complaints team`,
        );
      }

      // Build consultation context
      const context = await this.buildConsultationContext(
        ticketId,
        consultationData,
      );

      // Select appropriate strategy
      const strategy = this.selectReviewStrategy(context);

      // Execute review
      const result = await strategy.execute(context);

      // Record consultation
      await this.recordConsultation(ticketId, result, consultationData);

      // Update ticket status
      await this.updateTicketAfterReview(ticketId, result);

      // Send notifications
      await this.sendReviewNotifications(ticketId, result);

      this.logger.log(
        `Complaints consultation completed for ticket: ${ticketId}, decision: ${result.verdict}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `Error processing complaints consultation for ticket ${ticketId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Review ineligible ticket with human judgment
   * Core method implementing complaints team decision-making
   */
  async reviewTicket(
    ticketId: string,
    reviewInput: ComplaintsReviewInput,
  ): Promise<ComplaintsReviewResult> {
    this.logger.log(
      `Reviewing ticket: ${ticketId} with decision: ${reviewInput.decision}`,
    );

    try {
      const reviewId = uuidv4();
      const ticket = await this.ticketsService.getTicketById(ticketId);

      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Get context for informed decision making
      const eligibilityInfo = await this.eligibilityService.checkEligibility(
        ticket.userId,
      );
      const customerProfile = await this.buildCustomerProfile(ticket.userId);
      const riskAssessment = await this.assessRisk(ticket, reviewInput);

      // Validate business rules
      await this.validateBusinessRules(
        reviewInput,
        eligibilityInfo,
        customerProfile,
      );

      // Calculate customer satisfaction impact
      const satisfactionScore = this.calculateCustomerSatisfactionImpact(
        reviewInput.decision,
        customerProfile,
        riskAssessment,
      );

      // Handle escalation if needed
      let escalated = false;
      let escalationLevel = 0;
      if (
        reviewInput.escalationReason ||
        this.shouldAutoEscalate(reviewInput, riskAssessment)
      ) {
        const escalationResult = await this.escalateTicket(
          ticketId,
          reviewInput.escalationReason || EscalationReason.COMPLEX_CASE,
        );
        escalated = true;
        escalationLevel = escalationResult.escalationLevel;
      }

      // Handle free kit offer
      let freeKitOffered = false;
      if (
        reviewInput.decision === ComplaintsDecision.PROVIDE_FREE_KIT &&
        reviewInput.freeKitOffer
      ) {
        freeKitOffered = await this.processFreeKitOffer(
          ticketId,
          reviewInput.freeKitOffer,
        );
      }

      // Handle special case designation
      const specialCaseHandling = await this.handleSpecialCaseIfNeeded(
        ticketId,
        reviewInput,
        riskAssessment,
      );

      // Generate next steps
      const nextSteps = this.generateComplaintsNextSteps(
        reviewInput.decision,
        escalated,
        freeKitOffered,
      );

      const result: ComplaintsReviewResult = {
        ticketId,
        consultationType: ConsultationType.COMPLAINTS,
        verdict: reviewInput.decision,
        comments: reviewInput.comments,
        nextSteps,
        timestamp: new Date(),
        consultationId: reviewId,
        escalated,
        escalationLevel,
        freeKitOffered,
        specialCaseHandling: !!specialCaseHandling,
        customerSatisfactionScore: satisfactionScore,
        additionalData: {
          riskAssessment,
          customerProfile,
          satisfactionScore,
          businessRulesValidated: true,
        },
      };

      this.logger.log(
        `Ticket review completed: ${ticketId}, decision: ${reviewInput.decision}`,
      );
      return result;
    } catch (error) {
      this.logger.error(`Error reviewing ticket ${ticketId}:`, error);
      throw error;
    }
  }

  /**
   * Escalate ticket to higher authority
   * Implements escalation workflow with proper tracking
   */
  async escalateTicket(
    ticketId: string,
    escalationReason: EscalationReason,
  ): Promise<EscalationResult> {
    this.logger.log(
      `Escalating ticket: ${ticketId}, reason: ${escalationReason}`,
    );

    try {
      const escalationId = uuidv4();
      const ticket = await this.ticketsService.getTicketById(ticketId);

      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Determine escalation level and target
      const escalationLevel = this.determineEscalationLevel(
        escalationReason,
        ticket,
      );
      const escalatedTo = this.determineEscalationTarget(
        escalationLevel,
        escalationReason,
      );
      const priority = this.calculateEscalationPriority(
        escalationReason,
        ticket,
      );
      const deadline = this.calculateEscalationDeadline(priority);

      // Build additional context
      const additionalContext = await this.buildEscalationContext(
        ticket,
        escalationReason,
      );

      const escalationResult: EscalationResult = {
        ticketId,
        escalationId,
        escalatedTo,
        escalationLevel,
        reason: escalationReason,
        priority,
        deadline,
        additionalContext,
      };

      // Record escalation
      this.escalationRecords.set(escalationId, escalationResult);

      // Update ticket with escalation info
      await this.ticketsService.updateVerdict(ticketId, {
        complaintsVerdict: ComplaintsVerdict.SCHEDULE_DOCTOR_CONSULT,
        complaintsComments: `Escalated to ${escalatedTo} - ${escalationReason}`,
        //updatedBy: 'COMPLAINTS',
      });

      // Send escalation notifications
      await this.sendEscalationNotifications(escalationResult);

      this.logger.log(
        `Ticket escalated: ${ticketId}, level: ${escalationLevel}, to: ${escalatedTo}`,
      );
      return escalationResult;
    } catch (error) {
      this.logger.error(`Error escalating ticket ${ticketId}:`, error);
      throw error;
    }
  }

  /**
   * Handle special cases (legal threats, VIP customers, etc.)
   * Implements specialized workflows for high-risk scenarios
   */
  async handleSpecialCase(
    ticketId: string,
    caseType: SpecialCaseType,
  ): Promise<SpecialCaseResult> {
    this.logger.log(`Handling special case: ${ticketId}, type: ${caseType}`);

    try {
      const caseId = uuidv4();
      const ticket = await this.ticketsService.getTicketById(ticketId);

      if (!ticket) {
        throw new NotFoundException(`Ticket ${ticketId} not found`);
      }

      // Generate specialized handling instructions
      const specialInstructions = this.generateSpecialInstructions(
        caseType,
        ticket,
      );
      const immediateActions = this.generateImmediateActions(caseType);
      const restrictions = this.generateRestrictions(caseType);
      const escalationRequired = this.isEscalationRequired(caseType);

      const specialCaseResult: SpecialCaseResult = {
        ticketId,
        caseType,
        specialInstructions,
        escalationRequired,
        immediateActions,
        restrictions,
      };

      // Record special case
      this.specialCaseRecords.set(caseId, specialCaseResult);

      // Auto-escalate if required
      if (escalationRequired) {
        await this.escalateTicket(
          ticketId,
          this.mapSpecialCaseToEscalationReason(caseType),
        );
      }

      // Send special case notifications
      await this.sendSpecialCaseNotifications(specialCaseResult);

      this.logger.log(`Special case handled: ${ticketId}, type: ${caseType}`);
      return specialCaseResult;
    } catch (error) {
      this.logger.error(`Error handling special case ${ticketId}:`, error);
      throw error;
    }
  }

  /**
   * Get consultation history for a ticket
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
    const eligibilityInfo = await this.eligibilityService.checkEligibility(
      ticket.userId,
    );
    const customerHistory = await this.buildCustomerProfile(ticket.userId);

    return {
      ticket,
      eligibilityInfo,
      customerHistory,
      specialFlags: this.identifySpecialFlags(
        ticket,
        eligibilityInfo,
        customerHistory,
      ),
      consultationType: ConsultationType.COMPLAINTS,
      inputData: consultationData,
    };
  }

  private selectReviewStrategy(
    context: ConsultationContext,
  ): IConsultationStrategy {
    // Strategy selection based on ticket characteristics and risk factors
    const sortedStrategies = Array.from(this.reviewStrategies.entries())
      .map(([name, strategy]) => ({ name, strategy }))
      .filter(({ strategy }) => strategy.canHandle(context))
      .sort((a, b) => b.strategy.getPriority() - a.strategy.getPriority());

    if (sortedStrategies.length > 0) {
      this.logger.log(`Selected review strategy: ${sortedStrategies[0].name}`);
      return sortedStrategies[0].strategy;
    }

    // Default to standard strategy
    return this.reviewStrategies.get('standard')!;
  }

  private async buildCustomerProfile(userId: string): Promise<any> {
    // Build comprehensive customer profile for decision making
    return {
      userId,
      totalOrderValue: 15000, // Mock data
      previousTickets: 1,
      customerTier: 'STANDARD',
      communicationPreference: 'WHATSAPP',
      satisfactionHistory: [4, 5, 3, 4], // Previous satisfaction scores
      riskFlags: [],
      lastInteractionDate: new Date('2024-01-15'),
      responseRate: 0.85,
      treatmentCompliance: 0.78,
    };
  }

  private async assessRisk(
    ticket: any,
    reviewInput: ComplaintsReviewInput,
  ): Promise<any> {
    const riskFactors: string[] = [];
    let riskScore = 0;

    // Assess various risk factors
    if (reviewInput.comments.toLowerCase().includes('legal')) {
      riskFactors.push('legal_threat');
      riskScore += 30;
    }

    if (reviewInput.decision === ComplaintsDecision.REJECT) {
      riskScore += 15;
    }

    // Check for escalation patterns
    const history = await this.getConsultationHistory(ticket.id);
    if (history.length > 2) {
      riskFactors.push('multiple_escalations');
      riskScore += 20;
    }

    return {
      riskScore,
      riskFactors,
      riskLevel: riskScore > 40 ? 'HIGH' : riskScore > 20 ? 'MEDIUM' : 'LOW',
      mitigationRequired: riskScore > 30,
    };
  }

  private async validateBusinessRules(
    reviewInput: ComplaintsReviewInput,
    eligibilityInfo: any,
    customerProfile: any,
  ): Promise<void> {
    // Validate free kit business rules
    if (reviewInput.decision === ComplaintsDecision.PROVIDE_FREE_KIT) {
      if (!reviewInput.freeKitOffer) {
        throw new BadRequestException('Free kit offer details required');
      }

      if (reviewInput.freeKitOffer.quantity > this.MAX_FREE_KITS) {
        throw new BadRequestException(
          `Maximum ${this.MAX_FREE_KITS} free kits allowed`,
        );
      }

      // Check previous free kit offerings
      const previousOffers = await this.getPreviousFreeKitOffers(
        customerProfile.userId,
      );
      if (previousOffers.length >= 2) {
        throw new BadRequestException(
          'Customer has exceeded maximum free kit offers',
        );
      }
    }

    // Validate refund approval for ineligible customers
    if (
      reviewInput.decision === ComplaintsDecision.APPROVE_REFUND &&
      !eligibilityInfo.isEligible
    ) {
      if (
        !reviewInput.comments.includes('OVERRIDE') &&
        !reviewInput.specialInstructions
      ) {
        throw new BadRequestException(
          'Refund approval for ineligible customer requires override justification',
        );
      }
    }

    // Validate escalation requirements
    if (reviewInput.escalationReason === EscalationReason.LEGAL_THREAT) {
      if (!this.containsLegalThreatKeywords(reviewInput.comments)) {
        throw new BadRequestException(
          'Legal threat escalation requires evidence in comments',
        );
      }
    }
  }

  private calculateCustomerSatisfactionImpact(
    decision: ComplaintsDecision,
    customerProfile: any,
    riskAssessment: any,
  ): number {
    let baseScore = 3; // Neutral satisfaction

    switch (decision) {
      case ComplaintsDecision.APPROVE_REFUND:
        baseScore = 5;
        break;
      case ComplaintsDecision.PROVIDE_FREE_KIT:
        baseScore = 4;
        break;
      case ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT:
        baseScore = 3.5;
        break;
      case ComplaintsDecision.REJECT:
        baseScore = 2;
        break;
      case ComplaintsDecision.ESCALATE_TO_SENIOR:
        baseScore = 3; // Neutral but shows care
        break;
    }

    // Adjust based on customer profile
    if (customerProfile.customerTier === 'VIP') {
      baseScore = Math.min(5, baseScore + 0.5);
    }

    // Adjust based on risk
    if (riskAssessment.riskLevel === 'HIGH') {
      baseScore = Math.max(1, baseScore - 0.5);
    }

    return Math.round(baseScore * 10) / 10; // Round to 1 decimal
  }

  private shouldAutoEscalate(
    reviewInput: ComplaintsReviewInput,
    riskAssessment: any,
  ): boolean {
    // Auto-escalation conditions
    if (riskAssessment.riskLevel === 'HIGH') return true;
    if (reviewInput.decision === ComplaintsDecision.APPROVE_REFUND) return true;
    if (riskAssessment.riskFactors.includes('legal_threat')) return true;

    return false;
  }

  private async processFreeKitOffer(
    ticketId: string,
    freeKitOffer: any,
  ): Promise<boolean> {
    try {
      // Process free kit logistics (mock implementation)
      this.logger.log(
        `Processing free kit offer for ticket ${ticketId}: ${freeKitOffer.quantity} kits`,
      );

      // Would integrate with inventory and fulfillment services
      const estimatedDelivery = new Date(
        Date.now() + freeKitOffer.duration * 7 * 24 * 60 * 60 * 1000,
      );

      // Send kit dispatch notification
      await this.sendFreeKitNotification(ticketId, {
        ...freeKitOffer,
        estimatedDelivery: estimatedDelivery.toISOString(),
      });

      return true;
    } catch (error) {
      this.logger.error(
        `Error processing free kit offer for ticket ${ticketId}:`,
        error,
      );
      return false;
    }
  }

  private async handleSpecialCaseIfNeeded(
    ticketId: string,
    reviewInput: ComplaintsReviewInput,
    riskAssessment: any,
  ): Promise<SpecialCaseResult | null> {
    // Determine if special case handling is needed
    if (riskAssessment.riskFactors.includes('legal_threat')) {
      return this.handleSpecialCase(ticketId, SpecialCaseType.LEGAL_THREAT);
    }

    if (
      reviewInput.comments.toLowerCase().includes('media') ||
      reviewInput.comments.toLowerCase().includes('influencer')
    ) {
      return this.handleSpecialCase(ticketId, SpecialCaseType.MEDIA_ATTENTION);
    }

    return null;
  }

  private generateComplaintsNextSteps(
    decision: ComplaintsDecision,
    escalated: boolean,
    freeKitOffered: boolean,
  ): string[] {
    const steps: string[] = [];

    switch (decision) {
      case ComplaintsDecision.APPROVE_REFUND:
        steps.push('Process refund through finance team');
        steps.push('Send refund approval notification');
        if (escalated) steps.push('Await senior approval for refund');
        break;

      case ComplaintsDecision.REJECT:
        steps.push('Send detailed rejection notification');
        steps.push('Offer alternative solutions');
        steps.push('Document rejection reasons');
        break;

      case ComplaintsDecision.PROVIDE_FREE_KIT:
        if (freeKitOffered) {
          steps.push('Process free kit dispatch');
          steps.push('Send kit delivery confirmation');
          steps.push('Schedule follow-up after kit delivery');
        }
        break;

      case ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT:
        steps.push('Schedule doctor consultation');
        steps.push('Send consultation details to customer');
        steps.push('Prepare medical case summary');
        break;

      case ComplaintsDecision.ESCALATE_TO_SENIOR:
        steps.push('Transfer case to senior complaints team');
        steps.push('Prepare escalation summary');
        steps.push('Schedule senior review meeting');
        break;
    }

    return steps;
  }

  private determineEscalationLevel(
    escalationReason: EscalationReason,
    ticket: any,
  ): number {
    const levelMap: Record<EscalationReason, number> = {
      [EscalationReason.LEGAL_THREAT]: 3,
      [EscalationReason.VIP_CUSTOMER]: 2,
      [EscalationReason.COMPLEX_CASE]: 1,
      [EscalationReason.POLICY_EXCEPTION]: 2,
      [EscalationReason.CUSTOMER_DISSATISFACTION]: 1,
    };

    return levelMap[escalationReason] || 1;
  }

  private determineEscalationTarget(
    level: number,
    reason: EscalationReason,
  ): string {
    if (level >= 3) return 'Legal Department';
    if (level === 2) return 'Senior Complaints Manager';
    return 'Complaints Team Lead';
  }

  private calculateEscalationPriority(
    reason: EscalationReason,
    ticket: any,
  ): 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' {
    const priorityMap: Record<EscalationReason, string> = {
      [EscalationReason.LEGAL_THREAT]: 'URGENT',
      [EscalationReason.VIP_CUSTOMER]: 'HIGH',
      [EscalationReason.COMPLEX_CASE]: 'MEDIUM',
      [EscalationReason.POLICY_EXCEPTION]: 'HIGH',
      [EscalationReason.CUSTOMER_DISSATISFACTION]: 'MEDIUM',
    };

    return (priorityMap[reason] as any) || 'MEDIUM';
  }

  private calculateEscalationDeadline(priority: string): Date {
    const hours = {
      URGENT: 2,
      HIGH: 4,
      MEDIUM: 8,
      LOW: 24,
    };

    return new Date(Date.now() + (hours[priority] || 8) * 60 * 60 * 1000);
  }

  private async buildEscalationContext(
    ticket: any,
    reason: EscalationReason,
  ): Promise<Record<string, any>> {
    return {
      originalTicketReason: ticket.reason,
      customerHistory: await this.buildCustomerProfile(ticket.userId),
      previousEscalations: await this.getPreviousEscalations(ticket.id),
      urgencyIndicators: this.identifyUrgencyIndicators(ticket, reason),
      businessImpact: this.assessBusinessImpact(ticket, reason),
    };
  }

  private generateSpecialInstructions(
    caseType: SpecialCaseType,
    ticket: any,
  ): string[] {
    const instructionsMap: Record<SpecialCaseType, string[]> = {
      [SpecialCaseType.LEGAL_THREAT]: [
        'Document all communications carefully',
        'CC legal department on all responses',
        'Avoid any admission of liability',
        'Escalate immediately to legal team',
      ],
      [SpecialCaseType.VIP_CUSTOMER]: [
        'Prioritize response time',
        'Assign senior team member',
        'Offer premium support options',
        'Follow VIP communication protocol',
      ],
      [SpecialCaseType.MEDIA_ATTENTION]: [
        'Coordinate with PR department',
        'Draft responses carefully',
        'Monitor social media mentions',
        'Prepare public statement if needed',
      ],
      [SpecialCaseType.REGULATORY_COMPLAINT]: [
        'Document regulatory compliance',
        'Prepare detailed response',
        'Coordinate with compliance team',
        'Follow regulatory timeline requirements',
      ],
    };

    return instructionsMap[caseType] || [];
  }

  private generateImmediateActions(caseType: SpecialCaseType): string[] {
    const actionsMap: Record<SpecialCaseType, string[]> = {
      [SpecialCaseType.LEGAL_THREAT]: [
        'Notify legal department within 1 hour',
        'Preserve all documentation',
        'Suspend normal processing',
      ],
      [SpecialCaseType.VIP_CUSTOMER]: [
        'Acknowledge within 30 minutes',
        'Assign dedicated handler',
        'Prepare compensation options',
      ],
      [SpecialCaseType.MEDIA_ATTENTION]: [
        'Alert PR team immediately',
        'Monitor social channels',
        'Prepare holding statement',
      ],
      [SpecialCaseType.REGULATORY_COMPLAINT]: [
        'Log in compliance system',
        'Notify compliance officer',
        'Begin investigation process',
      ],
    };

    return actionsMap[caseType] || [];
  }

  private generateRestrictions(caseType: SpecialCaseType): string[] {
    const restrictionsMap: Record<SpecialCaseType, string[]> = {
      [SpecialCaseType.LEGAL_THREAT]: [
        'Do not make settlement offers without legal approval',
        'Do not admit fault or liability',
        'Do not provide detailed explanations without review',
      ],
      [SpecialCaseType.VIP_CUSTOMER]: [
        'Do not delegate to junior staff',
        'Do not use standard templates',
        'Do not impose normal processing delays',
      ],
      [SpecialCaseType.MEDIA_ATTENTION]: [
        'Do not respond publicly without PR approval',
        'Do not provide detailed statements',
        'Do not engage on social media',
      ],
      [SpecialCaseType.REGULATORY_COMPLAINT]: [
        'Do not alter existing documentation',
        'Do not provide informal responses',
        'Do not miss regulatory deadlines',
      ],
    };

    return restrictionsMap[caseType] || [];
  }

  // Utility methods

  private identifySpecialFlags(
    ticket: any,
    eligibilityInfo: any,
    customerHistory: any,
  ): string[] {
    const flags: string[] = [];

    if (customerHistory.customerTier === 'VIP') flags.push('vip_customer');
    if (
      customerHistory.totalOrderValue >
      this.ESCALATION_THRESHOLDS.HIGH_VALUE_CUSTOMER
    ) {
      flags.push('high_value_customer');
    }
    if (this.containsLegalThreatKeywords(ticket.reason))
      flags.push('legal_threat');
    if (
      customerHistory.previousTickets >
      this.ESCALATION_THRESHOLDS.MULTIPLE_TICKETS
    ) {
      flags.push('frequent_complainer');
    }

    return flags;
  }

  private containsLegalThreatKeywords(text: string): boolean {
    const lowerText = text.toLowerCase();
    return this.ESCALATION_THRESHOLDS.LEGAL_THREAT_KEYWORDS.some((keyword) =>
      lowerText.includes(keyword),
    );
  }

  private isEscalationRequired(caseType: SpecialCaseType): boolean {
    return [
      SpecialCaseType.LEGAL_THREAT,
      SpecialCaseType.REGULATORY_COMPLAINT,
      SpecialCaseType.MEDIA_ATTENTION,
    ].includes(caseType);
  }

  private mapSpecialCaseToEscalationReason(
    caseType: SpecialCaseType,
  ): EscalationReason {
    const mapping: Record<SpecialCaseType, EscalationReason> = {
      [SpecialCaseType.LEGAL_THREAT]: EscalationReason.LEGAL_THREAT,
      [SpecialCaseType.VIP_CUSTOMER]: EscalationReason.VIP_CUSTOMER,
      [SpecialCaseType.MEDIA_ATTENTION]: EscalationReason.VIP_CUSTOMER,
      [SpecialCaseType.REGULATORY_COMPLAINT]: EscalationReason.POLICY_EXCEPTION,
    };

    return mapping[caseType] || EscalationReason.COMPLEX_CASE;
  }

  // Mock data methods (replace with actual service integrations)

  private async getPreviousFreeKitOffers(userId: string): Promise<any[]> {
    // Mock implementation - would query actual database
    return [];
  }

  private async getPreviousEscalations(ticketId: string): Promise<any[]> {
    return Array.from(this.escalationRecords.values()).filter(
      (escalation) => escalation.ticketId === ticketId,
    );
  }

  private identifyUrgencyIndicators(
    ticket: any,
    reason: EscalationReason,
  ): string[] {
    const indicators: string[] = [];

    if (reason === EscalationReason.LEGAL_THREAT) {
      indicators.push('Legal action threatened');
    }

    return indicators;
  }

  private assessBusinessImpact(ticket: any, reason: EscalationReason): string {
    switch (reason) {
      case EscalationReason.LEGAL_THREAT:
        return 'HIGH - Potential legal liability';
      case EscalationReason.VIP_CUSTOMER:
        return 'MEDIUM - Reputation risk';
      case EscalationReason.COMPLEX_CASE:
        return 'LOW - Process improvement opportunity';
      default:
        return 'MEDIUM - Customer satisfaction impact';
    }
  }

  // Notification methods

  private async sendReviewNotifications(
    ticketId: string,
    result: ConsultationResult,
  ): Promise<void> {
    try {
      // Send appropriate notifications based on decision
      // Implementation would depend on the communications service
      this.logger.log(`Review notifications sent for ticket: ${ticketId}`);
    } catch (error) {
      this.logger.error(
        `Error sending review notifications for ticket ${ticketId}:`,
        error,
      );
    }
  }

  private async sendEscalationNotifications(
    escalationResult: EscalationResult,
  ): Promise<void> {
    try {
      // Send escalation notifications to relevant parties
      this.logger.log(
        `Escalation notifications sent for ticket: ${escalationResult.ticketId}`,
      );
    } catch (error) {
      this.logger.error(`Error sending escalation notifications:`, error);
    }
  }

  private async sendSpecialCaseNotifications(
    specialCaseResult: SpecialCaseResult,
  ): Promise<void> {
    try {
      // Send special case notifications
      this.logger.log(
        `Special case notifications sent for ticket: ${specialCaseResult.ticketId}`,
      );
    } catch (error) {
      this.logger.error(`Error sending special case notifications:`, error);
    }
  }

  private async sendFreeKitNotification(
    ticketId: string,
    kitDetails: any,
  ): Promise<void> {
    try {
      // Send free kit dispatch notification
      this.logger.log(`Free kit notification sent for ticket: ${ticketId}`);
    } catch (error) {
      this.logger.error(`Error sending free kit notification:`, error);
    }
  }

  // Record keeping methods

  private async recordConsultation(
    ticketId: string,
    result: ConsultationResult,
    consultationData: any,
  ): Promise<void> {
    const record: ConsultationRecord = {
      id: uuidv4(),
      ticketId,
      consultationType: ConsultationType.COMPLAINTS,
      consultantName: 'Complaints Agent',
      startTime: new Date(),
      endTime: new Date(),
      verdict: result.verdict as ComplaintsDecision,
      comments: result.comments,
      callAttempts: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.consultationRecords.set(record.id, record);
  }

  private async updateTicketAfterReview(
    ticketId: string,
    result: ConsultationResult,
  ): Promise<void> {
    const status = this.mapDecisionToTicketStatus(
      result.verdict as ComplaintsDecision,
    );
    await this.ticketsService.updateVerdict(ticketId, {
      complaintsVerdict: result.verdict as any,
      complaintsComments: result.comments,
      //updatedBy: 'COMPLAINTS',
    });
  }

  private mapDecisionToTicketStatus(decision: ComplaintsDecision): string {
    const statusMap: Record<ComplaintsDecision, string> = {
      [ComplaintsDecision.APPROVE_REFUND]: 'APPROVED',
      [ComplaintsDecision.REJECT]: 'REJECTED',
      [ComplaintsDecision.PROVIDE_FREE_KIT]: 'FREE_KIT_APPROVED',
      [ComplaintsDecision.SCHEDULE_DOCTOR_CONSULT]: 'PENDING_DOCTOR_REVIEW',
      [ComplaintsDecision.ESCALATE_TO_SENIOR]: 'ESCALATED',
    };

    return statusMap[decision];
  }
}

// Complaints Strategy Implementations

class StandardComplaintsStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.COMPLAINTS,
      verdict: ComplaintsDecision.PROVIDE_FREE_KIT,
      comments:
        'Standard complaints review - offering free kit as goodwill gesture',
      nextSteps: ['Process free kit', 'Send customer notification'],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return (
      !context.eligibilityInfo.isEligible &&
      !context.specialFlags.includes('legal_threat') &&
      !context.specialFlags.includes('vip_customer')
    );
  }

  getPriority(): number {
    return 1;
  }
}

class EscalatedComplaintsStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.COMPLAINTS,
      verdict: ComplaintsDecision.ESCALATE_TO_SENIOR,
      comments: 'Complex case requiring senior review',
      nextSteps: ['Escalate to senior team', 'Prepare detailed case summary'],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return (
      context.specialFlags.includes('high_value_customer') ||
      context.specialFlags.includes('frequent_complainer')
    );
  }

  getPriority(): number {
    return 3;
  }
}

class VIPComplaintsStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.COMPLAINTS,
      verdict: ComplaintsDecision.APPROVE_REFUND,
      comments: 'VIP customer - approving refund as per VIP policy',
      nextSteps: [
        'Process VIP refund',
        'Send premium notification',
        'Assign VIP handler',
      ],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return context.specialFlags.includes('vip_customer');
  }

  getPriority(): number {
    return 4;
  }
}

class LegalThreatStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.COMPLAINTS,
      verdict: ComplaintsDecision.ESCALATE_TO_SENIOR,
      comments: 'Legal threat identified - escalating to legal department',
      nextSteps: [
        'Notify legal team',
        'Preserve all documentation',
        'Schedule legal review',
      ],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    return context.specialFlags.includes('legal_threat');
  }

  getPriority(): number {
    return 5;
  }
}

class CompassionateStrategy implements IConsultationStrategy {
  async execute(context: ConsultationContext): Promise<ConsultationResult> {
    return {
      ticketId: context.ticket.id,
      consultationType: ConsultationType.COMPLAINTS,
      verdict: ComplaintsDecision.APPROVE_REFUND,
      comments:
        'Compassionate grounds - approving refund despite ineligibility',
      nextSteps: [
        'Process compassionate refund',
        'Document exceptional circumstances',
      ],
      timestamp: new Date(),
      consultationId: uuidv4(),
    };
  }

  canHandle(context: ConsultationContext): boolean {
    // Would be triggered by specific keywords or flags
    return context.inputData?.compassionateGrounds === true;
  }

  getPriority(): number {
    return 2;
  }
}

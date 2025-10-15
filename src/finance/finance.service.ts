import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RefundCalculationService } from './refund-calculation.service';
import { RefundCalculation } from '../tickets/entities/refund-calculation.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { CommunicationsService } from '../communications/communications.service';
import {
  AssignedTo,
  TicketStatus,
  RefundStatus,
  WhatsAppTemplateType,
} from '../common/enums';

export interface ProcessRefundRequest {
  ticketId: string;
  approvedAmount?: number;
  processingNotes?: string;
  bankDetails?: {
    accountNumber: string;
    ifscCode: string;
    accountHolderName: string;
    bankName: string;
  };
  skipCommunication?: boolean;
}

export interface ProcessRefundResponse {
  success: boolean;
  message: string;
  refundCalculation: RefundCalculation;
  transactionId?: string;
  estimatedProcessingDays?: number;
  nextSteps?: string[];
}

export interface BankDetailsCollectionForm {
  ticketId: string;
  userPhone: string;
  formUrl: string;
  expiresAt: Date;
  instructions: string[];
}

export interface RefundProcessingStatus {
  ticketId: string;
  status: RefundStatus;
  currentStage: string;
  completedSteps: string[];
  pendingSteps: string[];
  estimatedCompletion?: Date;
  issues?: string[];
}

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    @InjectRepository(RefundCalculation)
    private readonly refundCalculationRepository: Repository<RefundCalculation>,
    private readonly refundCalculationService: RefundCalculationService,
    private readonly communicationsService: CommunicationsService,
  ) {}

  /**
   * Auto-assign ticket to Finance team after doctor/complaints approval
   * @param ticketId Ticket ID to assign to finance
   * @param approvedAmount Amount approved for refund
   * @param processingNotes Notes from doctor/complaints team
   * @returns Updated ticket with finance assignment
   */
  async assignToFinance(
    ticketId: string,
    approvedAmount: number,
    processingNotes?: string,
  ): Promise<Ticket> {
    this.logger.log(
      `Assigning ticket ${ticketId} to Finance team with approved amount: ₹${approvedAmount}`,
    );

    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['user', 'refundCalculations'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    // Update ticket assignment
    ticket.assignedTo = AssignedTo.FINANCE;
    ticket.status = TicketStatus.ASSIGNED;

    // Create or update refund calculation
    let refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        ticketId,
      );

    if (!refundCalculation) {
      try {
        refundCalculation =
          await this.refundCalculationService.createRefundCalculation(
            ticketId,
            ticket.userId,
          );
      } catch (error) {
        this.logger.error(
          `Failed to create refund calculation for ticket ${ticketId}: ${error.message}`,
        );
        // Try to fetch again in case of race condition
        refundCalculation =
          await this.refundCalculationService.getRefundCalculationByTicketId(
            ticketId,
          );
        if (!refundCalculation) {
          throw new BadRequestException(
            `Unable to create or find refund calculation for ticket ${ticketId}: ${error.message}`,
          );
        }
      }
    }

    // Update approved amount
    await this.refundCalculationService.updateApprovedAmount(
      ticketId,
      approvedAmount,
      processingNotes,
    );

    const updatedTicket = await this.ticketRepository.save(ticket);

    // Send communication about finance assignment
    await this.communicationsService.sendWhatsAppMessage({
      ticketId,
      phoneNumber: ticket.user?.phone || '+911234567890',
      templateType: WhatsAppTemplateType.REFUND_APPROVED,
      templateData: {
        name: ticket.user?.name || 'Customer',
        ticketId: ticket.ticketId,
        amount: approvedAmount,
        processingTime: refundCalculation.hasCodOrders
          ? '7-10 business days'
          : '3-5 business days',
      },
    });

    this.logger.log(`Ticket ${ticketId} assigned to Finance team successfully`);
    return updatedTicket;
  }

  /**
   * Process refund based on payment method and requirements
   * @param request Process refund request with details
   * @returns Processing result with next steps
   */
  async processRefund(
    request: ProcessRefundRequest,
  ): Promise<ProcessRefundResponse> {
    this.logger.log(`Processing refund for ticket: ${request.ticketId}`);

    const ticket = await this.ticketRepository.findOne({
      where: { id: request.ticketId },
      relations: ['user', 'refundCalculations'],
    });

    if (!ticket) {
      throw new NotFoundException(
        `Ticket with ID ${request.ticketId} not found`,
      );
    }

    if (ticket.assignedTo !== AssignedTo.FINANCE) {
      throw new BadRequestException(
        `Ticket ${request.ticketId} is not assigned to Finance team`,
      );
    }

    let refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        request.ticketId,
      );

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${request.ticketId}`,
      );
    }

    // Validate refund calculation
    const validation =
      await this.refundCalculationService.validateRefundCalculation(
        request.ticketId,
      );
    if (!validation.isValid) {
      throw new BadRequestException(
        `Refund validation failed: ${validation.issues.join(', ')}`,
      );
    }

    const response: ProcessRefundResponse = {
      success: false,
      message: '',
      refundCalculation,
    };

    // Handle COD orders - require bank details
    if (
      refundCalculation.hasCodOrders &&
      refundCalculation.requiresBankDetails
    ) {
      if (!request.bankDetails && !refundCalculation.bankDetails) {
        // Generate bank details collection form
        const bankDetailsForm = await this.generateBankDetailsCollectionForm(
          request.ticketId,
          ticket.user.phone,
        );

        response.success = false;
        response.message = 'Bank details required for COD order refund';
        response.nextSteps = [
          'Customer needs to provide bank account details',
          `Form sent to: ${ticket.user.phone}`,
          `Form expires: ${bankDetailsForm.expiresAt.toLocaleDateString()}`,
          'Processing will continue after bank details submission',
        ];

        return response;
      }

      // Save bank details if provided
      if (request.bankDetails) {
        await this.saveBankDetails(request.ticketId, request.bankDetails);
      }

      // Process COD refund
      return await this.processCodRefund(request);
    }

    // Handle Prepaid orders - direct processing
    return await this.processPrepaidRefund(request);
  }

  /**
   * Generate bank details collection form for COD orders
   * @param ticketId Ticket ID
   * @param userPhone User's phone number
   * @returns Bank details collection form information
   */
  async generateBankDetailsCollectionForm(
    ticketId: string,
    userPhone: string,
  ): Promise<BankDetailsCollectionForm> {
    this.logger.log(
      `Generating bank details collection form for ticket: ${ticketId}`,
    );

    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['user'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    // In a real system, this would generate a secure form URL
    const formUrl = `https://forms.traya.com/bank-details/${ticketId}?token=${this.generateSecureToken()}`;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // Form expires in 7 days

    const bankDetailsForm: BankDetailsCollectionForm = {
      ticketId,
      userPhone,
      formUrl,
      expiresAt,
      instructions: [
        'Please fill out your bank account details for refund processing',
        'Ensure account holder name matches your order details',
        'Double-check IFSC code for faster processing',
        'Form will expire in 7 days',
        'Contact support if you face any issues',
      ],
    };

    // Send WhatsApp message with bank details form
    await this.communicationsService.sendWhatsAppMessage({
      ticketId,
      phoneNumber: userPhone,
      templateType: WhatsAppTemplateType.BANK_DETAILS_REQUEST,
      templateData: {
        name: ticket.user?.name || 'Customer',
        ticketId: ticket.ticketId,
        bankDetailsLink: formUrl,
        amount: 0, // Will be filled by the service
      },
    });

    this.logger.log(
      `Bank details form generated and sent for ticket: ${ticketId}`,
    );
    return bankDetailsForm;
  }

  /**
   * Process COD refund with bank transfer
   * @param request Process refund request
   * @returns Processing result
   */
  private async processCodRefund(
    request: ProcessRefundRequest,
  ): Promise<ProcessRefundResponse> {
    this.logger.log(`Processing COD refund for ticket: ${request.ticketId}`);

    const refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        request.ticketId,
      );

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${request.ticketId}`,
      );
    }

    const approvedAmount =
      request.approvedAmount || refundCalculation.approvedAmount;

    // Simulate bank transfer processing
    const transactionId = this.generateTransactionId('BANK_TRANSFER');

    // Mark as processed
    const processedCalculation =
      await this.refundCalculationService.markAsProcessed(
        request.ticketId,
        transactionId,
        refundCalculation.bankDetails,
      );

    // Update ticket status
    await this.updateTicketStatus(request.ticketId, TicketStatus.RESOLVED);

    // Send success communication
    if (!request.skipCommunication) {
      const ticket = await this.ticketRepository.findOne({
        where: { id: request.ticketId },
        relations: ['user'],
      });

      if (ticket) {
        await this.communicationsService.sendWhatsAppMessage({
          ticketId: request.ticketId,
          phoneNumber: ticket.user?.phone || '+911234567890',
          templateType: WhatsAppTemplateType.REFUND_APPROVED,
          templateData: {
            name: ticket.user?.name || 'Customer',
            ticketId: ticket.ticketId,
            amount: approvedAmount,
            trackingId: transactionId,
            refundMethod: 'Bank Transfer',
            processingTime: '5-7 business days',
          },
        });
      }
    }

    return {
      success: true,
      message: `COD refund of ₹${approvedAmount} processed successfully via bank transfer`,
      refundCalculation: processedCalculation,
      transactionId,
      estimatedProcessingDays: 7,
      nextSteps: [
        'Refund initiated to customer bank account',
        'Customer will receive amount in 5-7 business days',
        'Transaction ID shared with customer',
        'Ticket marked as resolved',
      ],
    };
  }

  /**
   * Process prepaid refund with auto-processing
   * @param request Process refund request
   * @returns Processing result
   */
  private async processPrepaidRefund(
    request: ProcessRefundRequest,
  ): Promise<ProcessRefundResponse> {
    this.logger.log(
      `Processing Prepaid refund for ticket: ${request.ticketId}`,
    );

    const refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        request.ticketId,
      );

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${request.ticketId}`,
      );
    }

    const approvedAmount =
      request.approvedAmount || refundCalculation.approvedAmount;

    // Simulate payment gateway refund processing
    const transactionId = this.generateTransactionId('GATEWAY_REFUND');

    // Mark as processed
    const processedCalculation =
      await this.refundCalculationService.markAsProcessed(
        request.ticketId,
        transactionId,
      );

    // Update ticket status
    await this.updateTicketStatus(request.ticketId, TicketStatus.RESOLVED);

    // Send success communication
    if (!request.skipCommunication) {
      const ticket = await this.ticketRepository.findOne({
        where: { id: request.ticketId },
        relations: ['user'],
      });

      if (ticket) {
        await this.communicationsService.sendWhatsAppMessage({
          ticketId: request.ticketId,
          phoneNumber: ticket.user?.phone || '+911234567890',
          templateType: WhatsAppTemplateType.REFUND_APPROVED,
          templateData: {
            name: ticket.user?.name || 'Customer',
            ticketId: ticket.ticketId,
            amount: approvedAmount,
            trackingId: transactionId,
            refundMethod: 'Original Payment Method',
            processingTime: '3-5 business days',
          },
        });
      }
    }

    return {
      success: true,
      message: `Prepaid refund of ₹${approvedAmount} processed successfully`,
      refundCalculation: processedCalculation,
      transactionId,
      estimatedProcessingDays: 5,
      nextSteps: [
        'Refund processed to original payment method',
        'Customer will receive amount in 3-5 business days',
        'Transaction ID generated and shared',
        'Ticket marked as resolved',
      ],
    };
  }

  /**
   * Handle undelivered orders in refund calculation
   * @param ticketId Ticket ID
   * @param includeUndelivered Whether to include undelivered orders in refund
   * @returns Updated refund calculation
   */
  async handleUndeliveredOrders(
    ticketId: string,
    includeUndelivered: boolean = false,
  ): Promise<RefundCalculation> {
    this.logger.log(
      `Handling undelivered orders for ticket: ${ticketId} (include: ${includeUndelivered})`,
    );

    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['user'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    // Get current calculation
    const calculationResult =
      await this.refundCalculationService.calculateRefundAmount(ticket.userId);

    if (includeUndelivered && calculationResult.undeliveredOrders.length > 0) {
      // Add undelivered order amounts to eligible amount
      const undeliveredAmount = calculationResult.undeliveredOrders.reduce(
        (sum, order) => sum + Number(order.amount),
        0,
      );

      // Update refund calculation with undelivered orders
      let refundCalculation =
        await this.refundCalculationService.getRefundCalculationByTicketId(
          ticketId,
        );

      if (refundCalculation) {
        refundCalculation.eligibleAmount += undeliveredAmount;
        refundCalculation.processingNotes =
          (refundCalculation.processingNotes || '') +
          ` | Undelivered orders included: ₹${undeliveredAmount}`;

        return await this.refundCalculationRepository.save(refundCalculation);
      }
    }

    // Return current calculation without changes
    const currentCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        ticketId,
      );

    if (!currentCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${ticketId}`,
      );
    }

    return currentCalculation;
  }

  /**
   * Get refund processing status
   * @param ticketId Ticket ID
   * @returns Current processing status with timeline
   */
  async getRefundProcessingStatus(
    ticketId: string,
  ): Promise<RefundProcessingStatus> {
    this.logger.log(`Getting refund processing status for ticket: ${ticketId}`);

    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['refundCalculations'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        ticketId,
      );

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${ticketId}`,
      );
    }

    const completedSteps: string[] = [];
    const pendingSteps: string[] = [];
    let currentStage = '';

    // Determine processing status
    switch (refundCalculation.status) {
      case RefundStatus.PENDING:
        currentStage = 'Pending Approval';
        pendingSteps.push('Awaiting doctor/complaints team approval');
        break;

      case RefundStatus.APPROVED:
        currentStage = 'Processing Refund';
        completedSteps.push('Refund approved');

        if (refundCalculation.hasCodOrders && !refundCalculation.bankDetails) {
          pendingSteps.push('Collecting bank details');
          pendingSteps.push('Processing bank transfer');
        } else {
          pendingSteps.push('Processing refund');
        }
        break;

      case RefundStatus.PROCESSED:
        currentStage = 'Completed';
        completedSteps.push('Refund approved');
        completedSteps.push('Refund processed');
        completedSteps.push('Amount transferred');
        break;

      case RefundStatus.REJECTED:
        currentStage = 'Rejected';
        completedSteps.push('Refund reviewed');
        completedSteps.push('Refund rejected');
        break;
    }

    // Estimate completion date
    let estimatedCompletion: Date | undefined;
    if (refundCalculation.status === RefundStatus.APPROVED) {
      estimatedCompletion = new Date();
      estimatedCompletion.setDate(
        estimatedCompletion.getDate() +
          (refundCalculation.hasCodOrders ? 7 : 5),
      );
    }

    return {
      ticketId,
      status: refundCalculation.status,
      currentStage,
      completedSteps,
      pendingSteps,
      estimatedCompletion,
    };
  }

  /**
   * Save bank details for COD refund processing
   * @param ticketId Ticket ID
   * @param bankDetails Bank account details
   * @returns Updated refund calculation
   */
  private async saveBankDetails(
    ticketId: string,
    bankDetails: any,
  ): Promise<RefundCalculation> {
    const refundCalculation =
      await this.refundCalculationService.getRefundCalculationByTicketId(
        ticketId,
      );

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${ticketId}`,
      );
    }

    refundCalculation.bankDetails = JSON.stringify(bankDetails);
    refundCalculation.requiresBankDetails = false; // Mark as fulfilled

    return await this.refundCalculationRepository.save(refundCalculation);
  }

  /**
   * Update ticket status
   * @param ticketId Ticket ID
   * @param status New status
   */
  private async updateTicketStatus(
    ticketId: string,
    status: TicketStatus,
  ): Promise<void> {
    await this.ticketRepository.update(ticketId, {
      status,
      updatedAt: new Date(),
    });
  }

  /**
   * Generate secure token for bank details form
   * @returns Secure token string
   */
  private generateSecureToken(): string {
    return (
      'tkn_' +
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15)
    );
  }

  /**
   * Generate transaction ID for refund processing
   * @param type Transaction type
   * @returns Transaction ID
   */
  private generateTransactionId(
    type: 'BANK_TRANSFER' | 'GATEWAY_REFUND',
  ): string {
    const prefix = type === 'BANK_TRANSFER' ? 'BT' : 'GR';
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}${timestamp}${random}`;
  }
}

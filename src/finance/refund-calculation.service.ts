import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RefundCalculation } from '../tickets/entities/refund-calculation.entity';
import { Order } from '../orders/entities/order.entity';
import { User } from '../users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { OrderStatus, PaymentMethod, RefundStatus } from '../common/enums';

export interface RefundCalculationResult {
  totalPaid: number;
  totalRefunded: number;
  eligibleAmount: number;
  orderBreakdown: {
    orderId: string;
    orderNumber: string;
    amount: number;
    paymentMethod: PaymentMethod;
    orderDate: string;
    deliveredAt: string;
    productCount: number;
    isValidKit: boolean;
  }[];
  refundHistory: {
    ticketId: string;
    amount: number;
    status: RefundStatus;
    processedAt: Date;
  }[];
  hasCodOrders: boolean;
  requiresBankDetails: boolean;
  undeliveredOrders: any[];
}

export interface TransactionHistory {
  userId: string;
  orders: {
    orderId: string;
    orderNumber: string;
    amount: number;
    paymentMethod: PaymentMethod;
    status: OrderStatus;
    orderDate: string;
    deliveredAt?: string;
    productCount: number;
    isValidKit: boolean;
  }[];
  refunds: {
    ticketId: string;
    amount: number;
    status: RefundStatus;
    createdAt: Date;
    processedAt?: Date;
  }[];
  summary: {
    totalOrdered: number;
    totalDelivered: number;
    totalRefunded: number;
    netAmount: number;
    codOrdersCount: number;
    prepaidOrdersCount: number;
  };
}

@Injectable()
export class RefundCalculationService {
  private readonly logger = new Logger(RefundCalculationService.name);

  constructor(
    @InjectRepository(RefundCalculation)
    private readonly refundCalculationRepository: Repository<RefundCalculation>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
  ) {}

  /**
   * Calculate eligible refund amount for a user
   * @param userId User ID to calculate refund for
   * @returns RefundCalculationResult with detailed breakdown
   */
  async calculateRefundAmount(
    userId: string,
  ): Promise<RefundCalculationResult> {
    this.logger.log(`Starting refund calculation for user: ${userId}`);

    // Verify user exists
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    // Get all delivered orders for the user
    const deliveredOrders = await this.orderRepository.find({
      where: {
        userId,
        status: OrderStatus.DELIVERED,
      },
      order: {
        orderDate: 'ASC',
      },
    });

    // Get previous refund calculations for this user
    const previousRefunds = await this.getPreviousRefunds(userId);

    // Get undelivered orders that might affect refund calculation
    const undeliveredOrders = await this.orderRepository.find({
      where: {
        userId,
        status: OrderStatus.PENDING,
      },
      order: {
        orderDate: 'ASC',
      },
    });

    // Calculate totals
    const totalPaid = deliveredOrders.reduce(
      (sum, order) => sum + Number(order.totalAmount),
      0,
    );
    const totalRefunded = previousRefunds.reduce(
      (sum, refund) => sum + Number(refund.approvedAmount || 0),
      0,
    );
    const eligibleAmount = Math.max(0, totalPaid - totalRefunded);

    // Check if COD orders exist
    const hasCodOrders = deliveredOrders.some(
      (order) => order.paymentMethod === PaymentMethod.COD,
    );

    // Prepare order breakdown
    const orderBreakdown = deliveredOrders.map((order) => ({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: Number(order.totalAmount),
      paymentMethod: order.paymentMethod,
      orderDate: order.orderDate,
      deliveredAt: order.deliveredAt,
      productCount: order.productCount,
      isValidKit: order.isValidKit,
    }));

    // Prepare refund history
    const refundHistory = previousRefunds.map((refund) => ({
      ticketId: refund.ticketId,
      amount: Number(refund.approvedAmount || refund.eligibleAmount),
      status: refund.status,
      processedAt: refund.processedAt,
    }));

    const result: RefundCalculationResult = {
      totalPaid,
      totalRefunded,
      eligibleAmount,
      orderBreakdown,
      refundHistory,
      hasCodOrders,
      requiresBankDetails: hasCodOrders, // COD orders require bank details for refund
      undeliveredOrders: undeliveredOrders.map((order) => ({
        orderId: order.id,
        orderNumber: order.orderNumber,
        amount: Number(order.totalAmount),
        paymentMethod: order.paymentMethod,
        orderDate: order.orderDate,
        status: order.status,
      })),
    };

    this.logger.log(
      `Refund calculation completed for user ${userId}: Eligible amount ₹${eligibleAmount}`,
    );
    return result;
  }

  /**
   * Create and save a refund calculation record
   * @param ticketId Ticket ID for the refund calculation
   * @param userId User ID for calculation
   * @returns Created RefundCalculation entity
   */
  async createRefundCalculation(
    ticketId: string,
    userId: string,
  ): Promise<RefundCalculation> {
    this.logger.log(`Creating refund calculation for ticket: ${ticketId}`);

    // Validate inputs
    if (!ticketId || !userId) {
      throw new BadRequestException('TicketId and userId are required');
    }

    // Verify ticket exists
    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
    });
    
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const calculationResult = await this.calculateRefundAmount(userId);

    // Check if calculation already exists for this ticket
    const existingCalculation = await this.refundCalculationRepository.findOne({
      where: { ticketId },
    });

    if (existingCalculation) {
      // Update existing calculation
      existingCalculation.totalPaid = calculationResult.totalPaid;
      existingCalculation.totalPreviousRefunds =
        calculationResult.totalRefunded;
      existingCalculation.eligibleAmount = calculationResult.eligibleAmount;
      existingCalculation.orderBreakdown = calculationResult.orderBreakdown;
      existingCalculation.refundHistory = calculationResult.refundHistory;
      existingCalculation.hasCodOrders = calculationResult.hasCodOrders;
      existingCalculation.requiresBankDetails =
        calculationResult.requiresBankDetails;

      return await this.refundCalculationRepository.save(existingCalculation);
    }

    // Create new calculation
    const refundCalculation = this.refundCalculationRepository.create({
      ticketId: ticketId, // Explicitly set ticketId
      totalPaid: calculationResult.totalPaid,
      totalPreviousRefunds: calculationResult.totalRefunded,
      eligibleAmount: calculationResult.eligibleAmount,
      orderBreakdown: calculationResult.orderBreakdown,
      refundHistory: calculationResult.refundHistory,
      status: RefundStatus.PENDING,
      hasCodOrders: calculationResult.hasCodOrders,
      requiresBankDetails: calculationResult.requiresBankDetails,
    });

    const savedCalculation =
      await this.refundCalculationRepository.save(refundCalculation);
    this.logger.log(
      `Refund calculation created with ID: ${savedCalculation.id}`,
    );

    return savedCalculation;
  }

  /**
   * Update refund calculation with approved amount
   * @param ticketId Ticket ID
   * @param approvedAmount Amount approved by doctor/complaints team
   * @param processingNotes Optional notes about the approval
   * @returns Updated RefundCalculation entity
   */
  async updateApprovedAmount(
    ticketId: string,
    approvedAmount: number,
    processingNotes?: string,
  ): Promise<RefundCalculation | null> {
    this.logger.log(
      `Updating approved amount for ticket ${ticketId}: ₹${approvedAmount}`,
    );

    const refundCalculation = await this.refundCalculationRepository.findOne({
      where: { ticketId },
    });

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${ticketId}`,
      );
    }

    refundCalculation.approvedAmount = approvedAmount;
    refundCalculation.status = RefundStatus.APPROVED;
    refundCalculation.ticketId = ticketId;

    if (processingNotes) {
      refundCalculation.processingNotes = processingNotes;
    }

    const updatedCalculation = await this.refundCalculationRepository.update(
      { ticketId },
      refundCalculation,
    );
    this.logger.log(`Approved amount updated for ticket ${ticketId}`);

    return (updatedCalculation?.affected ?? 0 > 0) ? refundCalculation : null;
  }

  /**
   * Mark refund as processed
   * @param ticketId Ticket ID
   * @param transactionId External payment gateway transaction ID
   * @param bankDetails Bank account details (for COD orders)
   * @returns Updated RefundCalculation entity
   */
  async markAsProcessed(
    ticketId: string,
    transactionId?: string,
    bankDetails?: string,
  ): Promise<RefundCalculation> {
    this.logger.log(`Marking refund as processed for ticket: ${ticketId}`);

    const refundCalculation = await this.refundCalculationRepository.findOne({
      where: { ticketId },
    });

    if (!refundCalculation) {
      throw new NotFoundException(
        `Refund calculation not found for ticket: ${ticketId}`,
      );
    }

    refundCalculation.status = RefundStatus.PROCESSED;
    refundCalculation.processedAt = new Date();

    if (transactionId) {
      refundCalculation.transactionId = transactionId;
    }

    if (bankDetails) {
      refundCalculation.bankDetails = bankDetails;
    }

    const processedCalculation =
      await this.refundCalculationRepository.save(refundCalculation);
    this.logger.log(`Refund marked as processed for ticket ${ticketId}`);

    return processedCalculation;
  }

  /**
   * Get transaction history for a user
   * @param userId User ID
   * @returns Complete transaction history with summary
   */
  async getTransactionHistory(userId: string): Promise<TransactionHistory> {
    this.logger.log(`Fetching transaction history for user: ${userId}`);

    // Verify user exists
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    // Get all orders for the user
    const orders = await this.orderRepository.find({
      where: { userId },
      order: { orderDate: 'DESC' },
    });

    // Get all refund calculations
    const refundCalculations = await this.getPreviousRefunds(userId);

    // Prepare order summary
    const orderSummary = orders.map((order) => ({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: Number(order.totalAmount),
      paymentMethod: order.paymentMethod,
      status: order.status,
      orderDate: order.orderDate,
      deliveredAt: order.deliveredAt,
      productCount: order.productCount,
      isValidKit: order.isValidKit,
    }));

    // Prepare refund summary
    const refundSummary = refundCalculations.map((refund) => ({
      ticketId: refund.ticketId,
      amount: Number(refund.approvedAmount || refund.eligibleAmount),
      status: refund.status,
      createdAt: refund.createdAt,
      processedAt: refund.processedAt,
    }));

    // Calculate summary statistics
    const totalOrdered = orders.reduce(
      (sum, order) => sum + Number(order.totalAmount),
      0,
    );
    const totalDelivered = orders
      .filter((order) => order.status === OrderStatus.DELIVERED)
      .reduce((sum, order) => sum + Number(order.totalAmount), 0);
    const totalRefunded = refundCalculations
      .filter((refund) => refund.status === RefundStatus.PROCESSED)
      .reduce((sum, refund) => sum + Number(refund.approvedAmount || 0), 0);
    const netAmount = totalDelivered - totalRefunded;
    const codOrdersCount = orders.filter(
      (order) => order.paymentMethod === PaymentMethod.COD,
    ).length;
    const prepaidOrdersCount = orders.filter(
      (order) => order.paymentMethod === PaymentMethod.PREPAID,
    ).length;

    const transactionHistory: TransactionHistory = {
      userId,
      orders: orderSummary,
      refunds: refundSummary,
      summary: {
        totalOrdered,
        totalDelivered,
        totalRefunded,
        netAmount,
        codOrdersCount,
        prepaidOrdersCount,
      },
    };

    this.logger.log(
      `Transaction history fetched for user ${userId}: ${orders.length} orders, ${refundCalculations.length} refunds`,
    );
    return transactionHistory;
  }

  /**
   * Get refund calculation by ticket ID
   * @param ticketId Ticket ID
   * @returns RefundCalculation entity or null
   */
  async getRefundCalculationByTicketId(
    ticketId: string,
  ): Promise<RefundCalculation | null> {
    return await this.refundCalculationRepository.findOne({
      where: { ticketId },
    });
  }

  /**
   * Get all previous refunds for a user
   * @param userId User ID
   * @returns Array of RefundCalculation entities
   */
  private async getPreviousRefunds(
    userId: string,
  ): Promise<RefundCalculation[]> {
    // Get all tickets for this user, then their refund calculations
    const userTickets = await this.ticketRepository.find({
      where: { userId },
      relations: ['refundCalculations'],
    });

    const allRefundCalculations: RefundCalculation[] = [];

    for (const ticket of userTickets) {
      if (ticket.refundCalculations && ticket.refundCalculations.length > 0) {
        allRefundCalculations.push(...ticket.refundCalculations);
      }
    }

    // Also get refund calculations directly by joining with tickets
    const directRefunds = await this.refundCalculationRepository
      .createQueryBuilder('refund')
      .innerJoin('refund.ticket', 'ticket')
      .where('ticket.userId = :userId', { userId })
      .getMany();

    // Combine and deduplicate
    const allRefunds = [...allRefundCalculations, ...directRefunds];
    const uniqueRefunds = allRefunds.filter(
      (refund, index, array) =>
        array.findIndex((r) => r.id === refund.id) === index,
    );

    return uniqueRefunds;
  }

  /**
   * Validate refund calculation before processing
   * @param ticketId Ticket ID
   * @returns Validation result with any issues
   */
  async validateRefundCalculation(ticketId: string): Promise<{
    isValid: boolean;
    issues: string[];
    calculation?: RefundCalculation;
  }> {
    const issues: string[] = [];

    const calculation = await this.refundCalculationRepository.findOne({
      where: { ticketId },
      relations: ['ticket'],
    });

    if (!calculation) {
      return {
        isValid: false,
        issues: ['Refund calculation not found for this ticket'],
      };
    }

    // Validate eligible amount is positive
    if (calculation.eligibleAmount <= 0) {
      issues.push('Eligible amount must be greater than zero');
    }

    // Validate approved amount doesn't exceed eligible amount
    if (
      calculation.approvedAmount &&
      calculation.approvedAmount > calculation.eligibleAmount
    ) {
      issues.push('Approved amount cannot exceed eligible amount');
    }

    // Check for COD orders requiring bank details
    if (
      calculation.hasCodOrders &&
      calculation.requiresBankDetails &&
      !calculation.bankDetails &&
      calculation.status === RefundStatus.APPROVED
    ) {
      issues.push('Bank details required for COD order refunds');
    }

    return {
      isValid: issues.length === 0,
      issues,
      calculation,
    };
  }
}

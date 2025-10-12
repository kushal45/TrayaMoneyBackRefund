import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Logger,
  HttpException,
  HttpStatus,
  ValidationPipe,
} from '@nestjs/common';
import { FinanceService, ProcessRefundRequest } from './finance.service';
import { RefundCalculationService } from './refund-calculation.service';
import { ProcessRefundDto, UndeliveredOrdersDto } from './dto/finance.dto';

@Controller('finance')
export class FinanceController {
  private readonly logger = new Logger(FinanceController.name);

  constructor(
    private readonly financeService: FinanceService,
    private readonly refundCalculationService: RefundCalculationService,
  ) {}

  /**
   * Calculate eligible refund amount for a user
   * GET /refund/calculate/:userId
   */
  @Get('refund/calculate/:userId')
  async calculateRefundAmount(@Param('userId') userId: string) {
    try {
      this.logger.log(`Calculating refund amount for user: ${userId}`);

      const calculation =
        await this.refundCalculationService.calculateRefundAmount(userId);

      return {
        success: true,
        message: 'Refund calculation completed successfully',
        data: {
          userId,
          calculation,
          breakdown: {
            totalPaid: calculation.totalPaid,
            totalRefunded: calculation.totalRefunded,
            eligibleAmount: calculation.eligibleAmount,
            requiresBankDetails: calculation.requiresBankDetails,
            hasCodOrders: calculation.hasCodOrders,
          },
          orders: calculation.orderBreakdown,
          refundHistory: calculation.refundHistory,
          undeliveredOrders: calculation.undeliveredOrders,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to calculate refund for user ${userId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to calculate refund amount',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Process refund for a ticket
   * POST /finance/process/:ticketId
   */
  @Post('process/:ticketId')
  async processRefund(
    @Param('ticketId') ticketId: string,
    @Body(ValidationPipe) processRefundDto?: ProcessRefundDto,
  ) {
    try {
      this.logger.log(`Processing refund for ticket: ${ticketId}`);

      const request: ProcessRefundRequest = {
        ticketId,
        ...processRefundDto,
      };

      const result = await this.financeService.processRefund(request);

      return {
        success: result.success,
        message: result.message,
        data: {
          ticketId,
          refundCalculation: {
            id: result.refundCalculation.id,
            ticketId: result.refundCalculation.ticketId,
            totalPaid: result.refundCalculation.totalPaid,
            eligibleAmount: result.refundCalculation.eligibleAmount,
            approvedAmount: result.refundCalculation.approvedAmount,
            status: result.refundCalculation.status,
            hasCodOrders: result.refundCalculation.hasCodOrders,
            requiresBankDetails: result.refundCalculation.requiresBankDetails,
            transactionId: result.refundCalculation.transactionId,
            processedAt: result.refundCalculation.processedAt,
            processingNotes: result.refundCalculation.processingNotes,
          },
          transactionId: result.transactionId,
          estimatedProcessingDays: result.estimatedProcessingDays,
          nextSteps: result.nextSteps,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to process refund for ticket ${ticketId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to process refund',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get transaction history for a user
   * GET /finance/transactions/:userId
   */
  @Get('transactions/:userId')
  async getTransactionHistory(
    @Param('userId') userId: string,
    @Query('includeOrders') includeOrders: string = 'true',
    @Query('includeRefunds') includeRefunds: string = 'true',
  ) {
    try {
      this.logger.log(`Fetching transaction history for user: ${userId}`);

      const transactionHistory =
        await this.refundCalculationService.getTransactionHistory(userId);

      // Filter based on query parameters
      const response = {
        userId: transactionHistory.userId,
        summary: transactionHistory.summary,
        orders: includeOrders === 'true' ? transactionHistory.orders : [],
        refunds: includeRefunds === 'true' ? transactionHistory.refunds : [],
      };

      return {
        success: true,
        message: 'Transaction history retrieved successfully',
        data: response,
        metadata: {
          totalOrders: transactionHistory.orders.length,
          totalRefunds: transactionHistory.refunds.length,
          includeOrders: includeOrders === 'true',
          includeRefunds: includeRefunds === 'true',
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch transaction history for user ${userId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to retrieve transaction history',
          error: error.message,
          userId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Assign ticket to Finance team (used by doctor/complaints services)
   * POST /finance/assign/:ticketId
   */
  @Post('assign/:ticketId')
  async assignToFinance(
    @Param('ticketId') ticketId: string,
    @Body()
    assignmentData: { approvedAmount: number; processingNotes?: string },
  ) {
    try {
      this.logger.log(`Assigning ticket ${ticketId} to Finance team`);

      const ticket = await this.financeService.assignToFinance(
        ticketId,
        assignmentData.approvedAmount,
        assignmentData.processingNotes,
      );

      return {
        success: true,
        message: 'Ticket assigned to Finance team successfully',
        data: {
          ticketId: ticket.id,
          ticketNumber: ticket.ticketId,
          assignedTo: ticket.assignedTo,
          status: ticket.status,
          approvedAmount: assignmentData.approvedAmount,
          processingNotes: assignmentData.processingNotes,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to assign ticket ${ticketId} to Finance: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to assign ticket to Finance team',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get refund calculation details for a ticket
   * GET /finance/calculation/:ticketId
   */
  @Get('calculation/:ticketId')
  async getRefundCalculation(@Param('ticketId') ticketId: string) {
    try {
      this.logger.log(`Getting refund calculation for ticket: ${ticketId}`);

      const calculation =
        await this.refundCalculationService.getRefundCalculationByTicketId(
          ticketId,
        );

      if (!calculation) {
        throw new HttpException(
          'Refund calculation not found',
          HttpStatus.NOT_FOUND,
        );
      }

      return {
        success: true,
        message: 'Refund calculation retrieved successfully',
        data: {
          id: calculation.id,
          ticketId: calculation.ticketId,
          totalPaid: calculation.totalPaid,
          totalPreviousRefunds: calculation.totalPreviousRefunds,
          eligibleAmount: calculation.eligibleAmount,
          approvedAmount: calculation.approvedAmount,
          orderBreakdown: calculation.orderBreakdown,
          refundHistory: calculation.refundHistory,
          status: calculation.status,
          hasCodOrders: calculation.hasCodOrders,
          requiresBankDetails: calculation.requiresBankDetails,
          bankDetails: calculation.bankDetails ? 'PROVIDED' : 'REQUIRED',
          transactionId: calculation.transactionId,
          processingNotes: calculation.processingNotes,
          processedAt: calculation.processedAt,
          createdAt: calculation.createdAt,
          updatedAt: calculation.updatedAt,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to get refund calculation for ticket ${ticketId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to retrieve refund calculation',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get refund processing status
   * GET /finance/status/:ticketId
   */
  @Get('status/:ticketId')
  async getRefundProcessingStatus(@Param('ticketId') ticketId: string) {
    try {
      this.logger.log(
        `Getting refund processing status for ticket: ${ticketId}`,
      );

      const status =
        await this.financeService.getRefundProcessingStatus(ticketId);

      return {
        success: true,
        message: 'Refund processing status retrieved successfully',
        data: status,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to get processing status for ticket ${ticketId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to retrieve processing status',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Handle undelivered orders in refund calculation
   * POST /finance/undelivered-orders
   */
  @Post('undelivered-orders')
  async handleUndeliveredOrders(
    @Body(ValidationPipe) undeliveredOrdersDto: UndeliveredOrdersDto,
  ) {
    try {
      this.logger.log(
        `Handling undelivered orders for ticket: ${undeliveredOrdersDto.ticketId}`,
      );

      const updatedCalculation =
        await this.financeService.handleUndeliveredOrders(
          undeliveredOrdersDto.ticketId,
          undeliveredOrdersDto.includeUndelivered,
        );

      return {
        success: true,
        message: `Undelivered orders ${undeliveredOrdersDto.includeUndelivered ? 'included in' : 'excluded from'} refund calculation`,
        data: {
          ticketId: updatedCalculation.ticketId,
          eligibleAmount: updatedCalculation.eligibleAmount,
          processingNotes: updatedCalculation.processingNotes,
          includeUndelivered: undeliveredOrdersDto.includeUndelivered,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to handle undelivered orders: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to handle undelivered orders',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Validate refund calculation
   * GET /finance/validate/:ticketId
   */
  @Get('validate/:ticketId')
  async validateRefundCalculation(@Param('ticketId') ticketId: string) {
    try {
      this.logger.log(`Validating refund calculation for ticket: ${ticketId}`);

      const validation =
        await this.refundCalculationService.validateRefundCalculation(ticketId);

      return {
        success: validation.isValid,
        message: validation.isValid
          ? 'Refund calculation is valid'
          : 'Refund calculation has issues',
        data: {
          ticketId,
          isValid: validation.isValid,
          issues: validation.issues,
          calculation: validation.calculation
            ? {
                id: validation.calculation.id,
                eligibleAmount: validation.calculation.eligibleAmount,
                approvedAmount: validation.calculation.approvedAmount,
                status: validation.calculation.status,
                hasCodOrders: validation.calculation.hasCodOrders,
                requiresBankDetails: validation.calculation.requiresBankDetails,
              }
            : null,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to validate refund calculation for ticket ${ticketId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to validate refund calculation',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Generate bank details collection form for COD orders
   * POST /finance/bank-details-form/:ticketId
   */
  @Post('bank-details-form/:ticketId')
  async generateBankDetailsForm(@Param('ticketId') ticketId: string) {
    try {
      this.logger.log(`Generating bank details form for ticket: ${ticketId}`);

      // Get ticket to extract user phone
      const ticket =
        await this.refundCalculationService.getRefundCalculationByTicketId(
          ticketId,
        );
      if (!ticket) {
        throw new HttpException('Ticket not found', HttpStatus.NOT_FOUND);
      }

      // This would typically get the user phone from the ticket's user relation
      // For now, using a placeholder
      const userPhone = '+91XXXXXXXXXX'; // In real implementation, get from ticket.user.phone

      const bankDetailsForm =
        await this.financeService.generateBankDetailsCollectionForm(
          ticketId,
          userPhone,
        );

      return {
        success: true,
        message: 'Bank details collection form generated and sent successfully',
        data: bankDetailsForm,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to generate bank details form for ticket ${ticketId}: ${error.message}`,
      );
      throw new HttpException(
        {
          success: false,
          message: 'Failed to generate bank details form',
          error: error.message,
          ticketId,
          timestamp: new Date().toISOString(),
        },
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Health check for finance module
   * GET /finance/health
   */
  @Get('health')
  async healthCheck() {
    return {
      success: true,
      message: 'Finance module is operational',
      data: {
        service: 'Finance Service',
        version: '1.0.0',
        status: 'healthy',
        features: [
          'Refund calculation',
          'Transaction history',
          'Finance team assignment',
          'COD/Prepaid processing',
          'Bank details collection',
          'Undelivered orders handling',
          'Refund validation',
        ],
      },
      timestamp: new Date().toISOString(),
    };
  }
}

import { Test, TestingModule } from '@nestjs/testing';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { RefundCalculationService } from './refund-calculation.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { RefundStatus, PaymentMethod, OrderStatus } from '../common/enums';

describe('FinanceController', () => {
  let controller: FinanceController;
  let financeService: FinanceService;
  let refundCalculationService: RefundCalculationService;

  const mockRefundCalculationResult = {
    totalPaid: 15000,
    totalRefunded: 5000,
    eligibleAmount: 10000,
    orderBreakdown: [
      {
        orderId: 'order-1',
        orderNumber: 'ORD-001',
        amount: 5000,
        paymentMethod: PaymentMethod.PREPAID,
        orderDate: '2024-01-15',
        deliveredAt: '2024-01-20',
        productCount: 4,
        isValidKit: true,
      },
      {
        orderId: 'order-2',
        orderNumber: 'ORD-002',
        amount: 10000,
        paymentMethod: PaymentMethod.COD,
        orderDate: '2024-02-15',
        deliveredAt: '2024-02-20',
        productCount: 5,
        isValidKit: true,
      },
    ],
    refundHistory: [
      {
        ticketId: 'ticket-old',
        amount: 5000,
        status: RefundStatus.PROCESSED,
        processedAt: new Date('2024-01-25'),
      },
    ],
    hasCodOrders: true,
    requiresBankDetails: true,
    undeliveredOrders: [],
  };

  const mockTransactionHistory = {
    userId: 'user-123',
    orders: [
      {
        orderId: 'order-1',
        orderNumber: 'ORD-001',
        amount: 5000,
        paymentMethod: PaymentMethod.PREPAID,
        status: OrderStatus.DELIVERED,
        orderDate: '2024-01-15',
        deliveredAt: '2024-01-20',
        productCount: 4,
        isValidKit: true,
      },
    ],
    refunds: [
      {
        ticketId: 'ticket-old',
        amount: 5000,
        status: RefundStatus.PROCESSED,
        createdAt: new Date('2024-01-20'),
        processedAt: new Date('2024-01-25'),
      },
    ],
    summary: {
      totalOrdered: 15000,
      totalDelivered: 15000,
      totalRefunded: 5000,
      netAmount: 10000,
      codOrdersCount: 1,
      prepaidOrdersCount: 1,
    },
  };

  const mockRefundCalculation = {
    id: 'refund-calc-1',
    ticketId: 'ticket-123',
    totalPaid: 15000,
    totalPreviousRefunds: 5000,
    eligibleAmount: 10000,
    approvedAmount: 8000,
    orderBreakdown: [],
    refundHistory: [],
    status: RefundStatus.APPROVED,
    hasCodOrders: true,
    requiresBankDetails: true,
    bankDetails: null,
    transactionId: null,
    processingNotes: 'Approved by doctor',
    processedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockProcessRefundResponse = {
    success: true,
    message: 'Refund processed successfully',
    refundCalculation: mockRefundCalculation,
    transactionId: 'GR123456789',
    estimatedProcessingDays: 5,
    nextSteps: [
      'Refund processed to original payment method',
      'Customer will receive amount in 3-5 business days',
      'Transaction ID generated and shared',
      'Ticket marked as resolved',
    ],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FinanceController],
      providers: [
        {
          provide: FinanceService,
          useValue: {
            assignToFinance: jest.fn(),
            processRefund: jest.fn(),
            generateBankDetailsCollectionForm: jest.fn(),
            handleUndeliveredOrders: jest.fn(),
            getRefundProcessingStatus: jest.fn(),
          },
        },
        {
          provide: RefundCalculationService,
          useValue: {
            calculateRefundAmount: jest.fn(),
            getTransactionHistory: jest.fn(),
            getRefundCalculationByTicketId: jest.fn(),
            validateRefundCalculation: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<FinanceController>(FinanceController);
    financeService = module.get<FinanceService>(FinanceService);
    refundCalculationService = module.get<RefundCalculationService>(RefundCalculationService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('calculateRefundAmount', () => {
    it('should calculate refund amount successfully', async () => {
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockResolvedValue(mockRefundCalculationResult as any);

      const result = await controller.calculateRefundAmount('user-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Refund calculation completed successfully');
      expect(result.data.userId).toBe('user-123');
      expect(result.data.calculation).toBeDefined();
      expect(result.data.breakdown.totalPaid).toBe(15000);
      expect(result.data.breakdown.totalRefunded).toBe(5000);
      expect(result.data.breakdown.eligibleAmount).toBe(10000);
      expect(result.data.breakdown.hasCodOrders).toBe(true);
      expect(result.data.breakdown.requiresBankDetails).toBe(true);
      expect(result.data.orders).toHaveLength(2);
      expect(result.data.refundHistory).toHaveLength(1);
      expect(result.timestamp).toBeDefined();
    });

    it('should handle user not found error', async () => {
      const notFoundError = new Error('User with ID non-existent-user not found');
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockRejectedValue(notFoundError);

      try {
        await controller.calculateRefundAmount('non-existent-user');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to calculate refund amount',
          error: notFoundError.message,
        });
      }
    });

    it('should handle unexpected errors', async () => {
      const unexpectedError = new Error('Database connection failed');
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockRejectedValue(unexpectedError);

      try {
        await controller.calculateRefundAmount('user-123');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to calculate refund amount',
          error: unexpectedError.message,
        });
      }
    });
  });

  describe('processRefund', () => {
    const processRefundDto = {
      ticketId: 'ticket-123',
      approvedAmount: 8000,
      processingNotes: 'Processing refund',
      skipCommunication: false,
    };

    it('should process refund successfully', async () => {
      jest.spyOn(financeService, 'processRefund').mockResolvedValue(mockProcessRefundResponse);

      const result = await controller.processRefund('ticket-123', processRefundDto);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Refund processed successfully');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.refundCalculation.id).toBe('refund-calc-1');
      expect(result.data.transactionId).toBe('GR123456789');
      expect(result.data.estimatedProcessingDays).toBe(5);
      expect(result.data.nextSteps).toHaveLength(4);
      expect(result.timestamp).toBeDefined();
    });

    it('should process refund with COD bank details', async () => {
      const codProcessRefundDto = {
        ...processRefundDto,
        bankDetails: {
          accountNumber: '1234567890',
          ifscCode: 'HDFC0000123',
          accountHolderName: 'John Doe',
          bankName: 'HDFC Bank',
        },
      };

      const codResponse = {
        ...mockProcessRefundResponse,
        transactionId: 'BT123456789',
        estimatedProcessingDays: 7,
        nextSteps: [
          'Refund initiated to customer bank transfer account',
          'Customer will receive amount in 5-7 business days',
          'Transaction ID shared with customer',
          'Ticket marked as resolved',
        ],
      };

      jest.spyOn(financeService, 'processRefund').mockResolvedValue(codResponse);

      const result = await controller.processRefund('ticket-123', codProcessRefundDto);

      expect(result.data.transactionId).toBe('BT123456789');
      expect(result.data.estimatedProcessingDays).toBe(7);
      expect(result.data.nextSteps[0]).toContain('bank');
    });

    it('should handle refund processing failure', async () => {
      const processingError = new Error('Refund validation failed');
      jest.spyOn(financeService, 'processRefund').mockRejectedValue(processingError);

      try {
        await controller.processRefund('ticket-123', processRefundDto);
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to process refund',
          error: processingError.message,
          ticketId: 'ticket-123',
        });
      }
    });

    it('should process refund without optional dto', async () => {
      jest.spyOn(financeService, 'processRefund').mockResolvedValue(mockProcessRefundResponse);

      const result = await controller.processRefund('ticket-123');

      expect(financeService.processRefund).toHaveBeenCalledWith({
        ticketId: 'ticket-123',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('getTransactionHistory', () => {
    it('should get transaction history successfully', async () => {
      jest.spyOn(refundCalculationService, 'getTransactionHistory').mockResolvedValue(mockTransactionHistory);

      const result = await controller.getTransactionHistory('user-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Transaction history retrieved successfully');
      expect(result.data.userId).toBe('user-123');
      expect(result.data.orders).toHaveLength(1);
      expect(result.data.refunds).toHaveLength(1);
      expect(result.data.summary.totalOrdered).toBe(15000);
      expect(result.metadata.totalOrders).toBe(1);
      expect(result.metadata.totalRefunds).toBe(1);
      expect(result.metadata.includeOrders).toBe(true);
      expect(result.metadata.includeRefunds).toBe(true);
    });

    it('should filter orders when includeOrders is false', async () => {
      jest.spyOn(refundCalculationService, 'getTransactionHistory').mockResolvedValue(mockTransactionHistory);

      const result = await controller.getTransactionHistory('user-123', 'false', 'true');

      expect(result.data.orders).toHaveLength(0);
      expect(result.data.refunds).toHaveLength(1);
      expect(result.metadata.includeOrders).toBe(false);
      expect(result.metadata.includeRefunds).toBe(true);
    });

    it('should filter refunds when includeRefunds is false', async () => {
      jest.spyOn(refundCalculationService, 'getTransactionHistory').mockResolvedValue(mockTransactionHistory);

      const result = await controller.getTransactionHistory('user-123', 'true', 'false');

      expect(result.data.orders).toHaveLength(1);
      expect(result.data.refunds).toHaveLength(0);
      expect(result.metadata.includeOrders).toBe(true);
      expect(result.metadata.includeRefunds).toBe(false);
    });

    it('should handle user not found error', async () => {
      const notFoundError = new Error('User with ID non-existent-user not found');
      jest.spyOn(refundCalculationService, 'getTransactionHistory').mockRejectedValue(notFoundError);

      try {
        await controller.getTransactionHistory('non-existent-user');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to retrieve transaction history',
          userId: 'non-existent-user',
        });
      }
    });
  });

  describe('assignToFinance', () => {
    const assignmentData = {
      approvedAmount: 8000,
      processingNotes: 'Approved by doctor',
    };

    const mockAssignedTicket = {
      id: 'ticket-123',
      ticketId: 'TKT-123',
      assignedTo: 'FINANCE',
      status: 'ASSIGNED',
    };

    it('should assign ticket to finance team successfully', async () => {
      jest.spyOn(financeService, 'assignToFinance').mockResolvedValue(mockAssignedTicket as any);

      const result = await controller.assignToFinance('ticket-123', assignmentData);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Ticket assigned to Finance team successfully');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.ticketNumber).toBe('TKT-123');
      expect(result.data.assignedTo).toBe('FINANCE');
      expect(result.data.status).toBe('ASSIGNED');
      expect(result.data.approvedAmount).toBe(8000);
      expect(result.data.processingNotes).toBe('Approved by doctor');
    });

    it('should handle ticket not found error', async () => {
      const notFoundError = new Error('Ticket with ID non-existent-ticket not found');
      jest.spyOn(financeService, 'assignToFinance').mockRejectedValue(notFoundError);

      try {
        await controller.assignToFinance('non-existent-ticket', assignmentData);
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to assign ticket to Finance team',
          ticketId: 'non-existent-ticket',
        });
      }
    });
  });

  describe('getRefundCalculation', () => {
    it('should get refund calculation successfully', async () => {
      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(mockRefundCalculation as any);

      const result = await controller.getRefundCalculation('ticket-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Refund calculation retrieved successfully');
      expect(result.data.id).toBe('refund-calc-1');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.totalPaid).toBe(15000);
      expect(result.data.eligibleAmount).toBe(10000);
      expect(result.data.approvedAmount).toBe(8000);
      expect(result.data.status).toBe(RefundStatus.APPROVED);
      expect(result.data.hasCodOrders).toBe(true);
      expect(result.data.requiresBankDetails).toBe(true);
      expect(result.data.bankDetails).toBe('REQUIRED'); // Since bankDetails is null
    });

    it('should handle refund calculation not found', async () => {
      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(null);

      try {
        await controller.getRefundCalculation('non-existent-ticket');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
        expect(error.getResponse().message).toContain('Failed to retrieve refund calculation');
      }
    });

    it('should show bank details as PROVIDED when available', async () => {
      const calculationWithBankDetails = {
        ...mockRefundCalculation,
        bankDetails: JSON.stringify({
          accountNumber: '1234567890',
          ifscCode: 'HDFC0000123',
          accountHolderName: 'John Doe',
          bankName: 'HDFC Bank',
        }),
      };

      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(calculationWithBankDetails as any);

      const result = await controller.getRefundCalculation('ticket-123');

      expect(result.data.bankDetails).toBe('PROVIDED');
    });
  });

  describe('getRefundProcessingStatus', () => {
    const mockProcessingStatus = {
      ticketId: 'ticket-123',
      status: RefundStatus.APPROVED,
      currentStage: 'Processing Refund',
      completedSteps: ['Refund approved'],
      pendingSteps: ['Processing refund'],
      estimatedCompletion: new Date('2024-12-20'),
    };

    it('should get refund processing status successfully', async () => {
      jest.spyOn(financeService, 'getRefundProcessingStatus').mockResolvedValue(mockProcessingStatus);

      const result = await controller.getRefundProcessingStatus('ticket-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Refund processing status retrieved successfully');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.status).toBe(RefundStatus.APPROVED);
      expect(result.data.currentStage).toBe('Processing Refund');
      expect(result.data.completedSteps).toContain('Refund approved');
      expect(result.data.pendingSteps).toContain('Processing refund');
      expect(result.data.estimatedCompletion).toBeDefined();
    });

    it('should handle ticket not found error', async () => {
      const notFoundError = new Error('Ticket with ID non-existent-ticket not found');
      jest.spyOn(financeService, 'getRefundProcessingStatus').mockRejectedValue(notFoundError);

      try {
        await controller.getRefundProcessingStatus('non-existent-ticket');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to retrieve processing status',
          ticketId: 'non-existent-ticket',
        });
      }
    });
  });

  describe('handleUndeliveredOrders', () => {
    const undeliveredOrdersDto = {
      ticketId: 'ticket-123',
      includeUndelivered: true,
    };

    const mockUpdatedCalculation = {
      ...mockRefundCalculation,
      eligibleAmount: 12000, // Increased by undelivered orders
      processingNotes: 'Test refund | Undelivered orders included: ₹2000',
    };

    it('should handle undelivered orders successfully', async () => {
      jest.spyOn(financeService, 'handleUndeliveredOrders').mockResolvedValue(mockUpdatedCalculation as any);

      const result = await controller.handleUndeliveredOrders(undeliveredOrdersDto);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Undelivered orders included in refund calculation');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.eligibleAmount).toBe(12000);
      expect(result.data.includeUndelivered).toBe(true);
      expect(result.data.processingNotes).toContain('Undelivered orders included');
    });

    it('should handle excluding undelivered orders', async () => {
      const excludeUndeliveredDto = {
        ticketId: 'ticket-123',
        includeUndelivered: false,
      };

      jest.spyOn(financeService, 'handleUndeliveredOrders').mockResolvedValue(mockRefundCalculation as any);

      const result = await controller.handleUndeliveredOrders(excludeUndeliveredDto);

      expect(result.message).toBe('Undelivered orders excluded from refund calculation');
      expect(result.data.includeUndelivered).toBe(false);
    });

    it('should handle service errors', async () => {
      const serviceError = new Error('Failed to process undelivered orders');
      jest.spyOn(financeService, 'handleUndeliveredOrders').mockRejectedValue(serviceError);

      try {
        await controller.handleUndeliveredOrders(undeliveredOrdersDto);
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to handle undelivered orders',
          error: serviceError.message,
        });
      }
    });
  });

  describe('validateRefundCalculation', () => {
    const mockValidationResult = {
      ticketId: 'ticket-123',
      isValid: true,
      issues: [],
      calculation: {
        id: 'refund-calc-1',
        eligibleAmount: 10000,
        approvedAmount: 8000,
        status: RefundStatus.APPROVED,
        hasCodOrders: true,
        requiresBankDetails: true,
      },
    };

    it('should validate refund calculation successfully', async () => {
      jest.spyOn(refundCalculationService, 'validateRefundCalculation').mockResolvedValue(mockValidationResult);

      const result = await controller.validateRefundCalculation('ticket-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Refund calculation is valid');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.isValid).toBe(true);
      expect(result.data.issues).toHaveLength(0);
      expect(result.data.calculation).toBeDefined();
    });

    it('should handle validation issues', async () => {
      const invalidValidationResult = {
        ticketId: 'ticket-123',
        isValid: false,
        issues: ['Eligible amount must be greater than zero', 'Bank details required'],
        calculation: null,
      };

      jest.spyOn(refundCalculationService, 'validateRefundCalculation').mockResolvedValue(invalidValidationResult);

      const result = await controller.validateRefundCalculation('ticket-123');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Refund calculation has issues');
      expect(result.data.isValid).toBe(false);
      expect(result.data.issues).toHaveLength(2);
      expect(result.data.calculation).toBeNull();
    });

    it('should handle service errors', async () => {
      const serviceError = new Error('Validation service failed');
      jest.spyOn(refundCalculationService, 'validateRefundCalculation').mockRejectedValue(serviceError);

      try {
        await controller.validateRefundCalculation('ticket-123');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to validate refund calculation',
          ticketId: 'ticket-123',
        });
      }
    });
  });

  describe('generateBankDetailsForm', () => {
    const mockBankDetailsForm = {
      ticketId: 'ticket-123',
      userPhone: '+919876543210',
      formUrl: 'https://forms.traya.com/bank-details/ticket-123',
      expiresAt: new Date('2024-12-20'),
      instructions: [
        'Please fill out your bank account details for refund processing',
        'Ensure account holder name matches your order details',
        'Double-check IFSC code for faster processing',
        'Form will expire in 7 days',
        'Contact support if you face any issues',
      ],
    };

    it('should generate bank details form successfully', async () => {
      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(mockRefundCalculation as any);
      jest.spyOn(financeService, 'generateBankDetailsCollectionForm').mockResolvedValue(mockBankDetailsForm);

      const result = await controller.generateBankDetailsForm('ticket-123');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Bank details collection form generated and sent successfully');
      expect(result.data.ticketId).toBe('ticket-123');
      expect(result.data.formUrl).toContain('bank-details');
      expect(result.data.expiresAt).toBeDefined();
      expect(result.data.instructions).toHaveLength(5);
    });

    it('should handle ticket not found', async () => {
      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(null);

      try {
        await controller.generateBankDetailsForm('non-existent-ticket');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
        expect(error.getResponse().message).toContain('Failed to generate bank details form');
      }
    });

    it('should handle service errors', async () => {
      jest.spyOn(refundCalculationService, 'getRefundCalculationByTicketId').mockResolvedValue(mockRefundCalculation as any);
      const serviceError = new Error('Form generation failed');
      jest.spyOn(financeService, 'generateBankDetailsCollectionForm').mockRejectedValue(serviceError);

      try {
        await controller.generateBankDetailsForm('ticket-123');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect(error.getResponse()).toMatchObject({
          success: false,
          message: 'Failed to generate bank details form',
          ticketId: 'ticket-123',
        });
      }
    });
  });

  describe('healthCheck', () => {
    it('should return finance module health status', async () => {
      const result = await controller.healthCheck();

      expect(result.success).toBe(true);
      expect(result.message).toBe('Finance module is operational');
      expect(result.data.service).toBe('Finance Service');
      expect(result.data.version).toBe('1.0.0');
      expect(result.data.status).toBe('healthy');
      expect(result.data.features).toBeInstanceOf(Array);
      expect(result.data.features).toContain('Refund calculation');
      expect(result.data.features).toContain('Transaction history');
      expect(result.data.features).toContain('Finance team assignment');
      expect(result.data.features).toContain('COD/Prepaid processing');
      expect(result.data.features).toContain('Bank details collection');
      expect(result.data.features).toContain('Undelivered orders handling');
      expect(result.data.features).toContain('Refund validation');
      expect(result.timestamp).toBeDefined();
    });
  });

  describe('Response format consistency', () => {
    it('should maintain consistent response format across all endpoints', async () => {
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockResolvedValue(mockRefundCalculationResult as any);

      const result = await controller.calculateRefundAmount('user-123');

      // Check standard response format
      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('timestamp');
      expect(typeof result.success).toBe('boolean');
      expect(typeof result.message).toBe('string');
      expect(typeof result.timestamp).toBe('string');
    });

    it('should maintain consistent error response format', async () => {
      const serviceError = new Error('Service error');
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockRejectedValue(serviceError);

      try {
        await controller.calculateRefundAmount('user-123');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        const response = error.getResponse();
        expect(response).toHaveProperty('success', false);
        expect(response).toHaveProperty('message');
        expect(response).toHaveProperty('error');
        expect(response).toHaveProperty('timestamp');
      }
    });
  });

  describe('Input validation and edge cases', () => {
    it('should handle empty user ID gracefully', async () => {
      jest.spyOn(refundCalculationService, 'calculateRefundAmount').mockRejectedValue(new Error('Invalid user ID'));

      try {
        await controller.calculateRefundAmount('');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
      }
    });

    it('should handle malformed ticket IDs', async () => {
      jest.spyOn(financeService, 'processRefund').mockRejectedValue(new Error('Invalid ticket ID format'));

      try {
        await controller.processRefund('invalid-ticket-id', { ticketId: 'invalid' });
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
      }
    });

    it('should handle null or undefined dto values', async () => {
      jest.spyOn(financeService, 'processRefund').mockResolvedValue(mockProcessRefundResponse);

      const result = await controller.processRefund('ticket-123', undefined);

      expect(result.success).toBe(true);
      expect(financeService.processRefund).toHaveBeenCalledWith({ ticketId: 'ticket-123' });
    });
  });
});
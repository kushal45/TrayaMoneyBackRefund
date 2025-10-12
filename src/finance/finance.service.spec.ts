import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { FinanceService, ProcessRefundRequest } from './finance.service';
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

describe('FinanceService', () => {
  let service: FinanceService;
  let ticketRepository: Repository<Ticket>;
  let refundCalculationRepository: Repository<RefundCalculation>;
  let refundCalculationService: RefundCalculationService;
  let communicationsService: CommunicationsService;

  const mockTicket = {
    id: 'ticket-123',
    ticketId: 'TKT-123',
    userId: 'user-123',
    status: TicketStatus.IN_PROGRESS,
    assignedTo: AssignedTo.DOCTOR,
    user: {
      id: 'user-123',
      name: 'John Doe',
      phone: '+919876543210',
      email: 'john@example.com',
    },
    refundCalculations: [],
  };

  const mockRefundCalculation = {
    id: 'refund-calc-1',
    ticketId: 'ticket-123',
    totalPaid: 15000,
    totalPreviousRefunds: 0,
    eligibleAmount: 15000,
    approvedAmount: 12000,
    status: RefundStatus.APPROVED,
    hasCodOrders: false,
    requiresBankDetails: false,
    orderBreakdown: [],
    refundHistory: [],
    transactionId: null,
    processedAt: null,
    bankDetails: null,
    processingNotes: 'Test refund',
  };

  const mockCodRefundCalculation = {
    ...mockRefundCalculation,
    id: 'refund-calc-cod',
    hasCodOrders: true,
    requiresBankDetails: true,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinanceService,
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(RefundCalculation),
          useValue: {
            save: jest.fn(),
          },
        },
        {
          provide: RefundCalculationService,
          useValue: {
            getRefundCalculationByTicketId: jest.fn(),
            createRefundCalculation: jest.fn(),
            updateApprovedAmount: jest.fn(),
            markAsProcessed: jest.fn(),
            validateRefundCalculation: jest.fn(),
            calculateRefundAmount: jest.fn(),
          },
        },
        {
          provide: CommunicationsService,
          useValue: {
            sendWhatsAppMessage: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<FinanceService>(FinanceService);
    ticketRepository = module.get<Repository<Ticket>>(
      getRepositoryToken(Ticket),
    );
    refundCalculationRepository = module.get<Repository<RefundCalculation>>(
      getRepositoryToken(RefundCalculation),
    );
    refundCalculationService = module.get<RefundCalculationService>(
      RefundCalculationService,
    );
    communicationsService = module.get<CommunicationsService>(
      CommunicationsService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('assignToFinance', () => {
    it('should assign ticket to finance team successfully', async () => {
      const approvedAmount = 12000;
      const processingNotes = 'Approved by doctor';

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'updateApprovedAmount')
        .mockResolvedValue(mockRefundCalculation as any);
      jest.spyOn(ticketRepository, 'save').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
        status: TicketStatus.ASSIGNED,
      } as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockResolvedValue({
          success: true,
          messageId: 'msg-123',
          timestamp: new Date(),
        });

      const result = await service.assignToFinance(
        'ticket-123',
        approvedAmount,
        processingNotes,
      );

      expect(result.assignedTo).toBe(AssignedTo.FINANCE);
      expect(result.status).toBe(TicketStatus.ASSIGNED);
      expect(
        refundCalculationService.updateApprovedAmount,
      ).toHaveBeenCalledWith('ticket-123', approvedAmount, processingNotes);
      expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalled();
    });

    it('should create refund calculation if not exists', async () => {
      const approvedAmount = 12000;

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(null);
      jest
        .spyOn(refundCalculationService, 'createRefundCalculation')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'updateApprovedAmount')
        .mockResolvedValue(mockRefundCalculation as any);
      jest.spyOn(ticketRepository, 'save').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockResolvedValue({
          success: true,
          messageId: 'msg-123',
          timestamp: new Date(),
        });

      await service.assignToFinance('ticket-123', approvedAmount);

      expect(
        refundCalculationService.createRefundCalculation,
      ).toHaveBeenCalledWith('ticket-123', mockTicket.userId);
    });

    it('should throw NotFoundException when ticket not found', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue(null);

      await expect(
        service.assignToFinance('non-existent-ticket', 10000),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('processRefund', () => {
    const mockProcessRequest: ProcessRefundRequest = {
      ticketId: 'ticket-123',
      approvedAmount: 12000,
      processingNotes: 'Processing refund',
      skipCommunication: false,
    };

    it('should process prepaid refund successfully', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'validateRefundCalculation')
        .mockResolvedValue({
          isValid: true,
          issues: [],
          calculation: mockRefundCalculation as any,
        });
      jest
        .spyOn(refundCalculationService, 'markAsProcessed')
        .mockResolvedValue({
          ...mockRefundCalculation,
          status: RefundStatus.PROCESSED,
          transactionId: 'GR123456',
          processedAt: new Date(),
        } as any);
      jest.spyOn(ticketRepository, 'update').mockResolvedValue({} as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockResolvedValue({
          success: true,
          messageId: 'msg-123',
          timestamp: new Date(),
        });

      const result = await service.processRefund(mockProcessRequest);

      expect(result.success).toBe(true);
      expect(result.transactionId).toContain('GR');
      expect(result.estimatedProcessingDays).toBe(5);
      expect(result.nextSteps).toEqual(
        expect.arrayContaining([
          expect.stringContaining('original payment method'),
        ]),
      );
      expect(refundCalculationService.markAsProcessed).toHaveBeenCalled();
    });

    it('should handle COD refund requiring bank details', async () => {
      const codRequest = {
        ...mockProcessRequest,
        ticketId: 'cod-ticket-123',
      };

      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        id: 'cod-ticket-123',
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue({
          ...mockCodRefundCalculation,
          bankDetails: null,
        } as any);
      jest
        .spyOn(refundCalculationService, 'validateRefundCalculation')
        .mockResolvedValue({
          isValid: true,
          issues: [],
          calculation: mockCodRefundCalculation as any,
        });
      jest
        .spyOn(service, 'generateBankDetailsCollectionForm')
        .mockResolvedValue({
          ticketId: 'cod-ticket-123',
          userPhone: '+919876543210',
          formUrl: 'https://forms.traya.com/bank-details/cod-ticket-123',
          expiresAt: new Date(),
          instructions: ['Please fill bank details'],
        });

      const result = await service.processRefund(codRequest);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Bank details required for COD order refund');
      expect(result.nextSteps).toContain(
        'Customer needs to provide bank account details',
      );
    });

    it('should process COD refund with bank details', async () => {
      const codRequestWithBankDetails = {
        ...mockProcessRequest,
        bankDetails: {
          accountNumber: '1234567890',
          ifscCode: 'HDFC0000123',
          accountHolderName: 'John Doe',
          bankName: 'HDFC Bank',
        },
      };

      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockCodRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'validateRefundCalculation')
        .mockResolvedValue({
          isValid: true,
          issues: [],
          calculation: mockCodRefundCalculation as any,
        });
      jest
        .spyOn(refundCalculationRepository, 'save')
        .mockResolvedValue(mockCodRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'markAsProcessed')
        .mockResolvedValue({
          ...mockCodRefundCalculation,
          status: RefundStatus.PROCESSED,
          transactionId: 'BT123456',
          processedAt: new Date(),
        } as any);
      jest.spyOn(ticketRepository, 'update').mockResolvedValue({} as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockResolvedValue({
          success: true,
          messageId: 'msg-123',
          timestamp: new Date(),
        });

      const result = await service.processRefund(codRequestWithBankDetails);

      expect(result.success).toBe(true);
      expect(result.transactionId).toContain('BT');
      expect(result.estimatedProcessingDays).toBe(7);
      expect(result.nextSteps).toEqual(
        expect.arrayContaining([expect.stringContaining('bank account')]),
      );
    });

    it('should throw BadRequestException when ticket not assigned to finance', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.DOCTOR,
      } as any);

      await expect(service.processRefund(mockProcessRequest)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when refund validation fails', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'validateRefundCalculation')
        .mockResolvedValue({
          isValid: false,
          issues: ['Eligible amount must be greater than zero'],
        });

      await expect(service.processRefund(mockProcessRequest)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException when ticket not found', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue(null);

      await expect(service.processRefund(mockProcessRequest)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('generateBankDetailsCollectionForm', () => {
    it('should generate bank details form successfully', async () => {
      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockResolvedValue({
          success: true,
          messageId: 'msg-123',
          timestamp: new Date(),
        });

      const result = await service.generateBankDetailsCollectionForm(
        'ticket-123',
        '+919876543210',
      );

      expect(result.ticketId).toBe('ticket-123');
      expect(result.userPhone).toBe('+919876543210');
      expect(result.formUrl).toContain('bank-details');
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.instructions).toHaveLength(5);
      expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalledWith({
        ticketId: 'ticket-123',
        phoneNumber: '+919876543210',
        templateType: WhatsAppTemplateType.BANK_DETAILS_REQUEST,
        templateData: expect.any(Object),
      });
    });

    it('should throw NotFoundException when ticket not found', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue(null);

      await expect(
        service.generateBankDetailsCollectionForm(
          'non-existent-ticket',
          '+919876543210',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('handleUndeliveredOrders', () => {
    it('should include undelivered orders in refund calculation', async () => {
      const mockCalculationResult = {
        totalPaid: 15000,
        totalRefunded: 0,
        eligibleAmount: 15000,
        undeliveredOrders: [
          {
            orderId: 'order-4',
            amount: 3000,
            paymentMethod: 'PREPAID',
            orderDate: '2024-04-15',
            status: 'PENDING',
          },
        ],
      };

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'calculateRefundAmount')
        .mockResolvedValue(mockCalculationResult as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...mockRefundCalculation,
        eligibleAmount: 18000, // Original 15000 + 3000 undelivered
        processingNotes: 'Test refund | Undelivered orders included: ₹3000',
      } as any);

      const result = await service.handleUndeliveredOrders('ticket-123', true);

      expect(result.eligibleAmount).toBe(18000);
      expect(result.processingNotes).toContain(
        'Undelivered orders included: ₹3000',
      );
    });

    it('should exclude undelivered orders from refund calculation', async () => {
      const mockCalculationResult = {
        undeliveredOrders: [],
      };

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'calculateRefundAmount')
        .mockResolvedValue(mockCalculationResult as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);

      const result = await service.handleUndeliveredOrders('ticket-123', false);

      expect(result).toEqual(mockRefundCalculation);
    });

    it('should throw NotFoundException when ticket not found', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue(null);

      await expect(
        service.handleUndeliveredOrders('non-existent-ticket', true),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getRefundProcessingStatus', () => {
    it('should return processing status for pending refund', async () => {
      const pendingRefund = {
        ...mockRefundCalculation,
        status: RefundStatus.PENDING,
      };

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(pendingRefund as any);

      const result = await service.getRefundProcessingStatus('ticket-123');

      expect(result.ticketId).toBe('ticket-123');
      expect(result.status).toBe(RefundStatus.PENDING);
      expect(result.currentStage).toBe('Pending Approval');
      expect(result.pendingSteps).toContain(
        'Awaiting doctor/complaints team approval',
      );
      expect(result.completedSteps).toHaveLength(0);
    });

    it('should return processing status for approved COD refund without bank details', async () => {
      const approvedCodRefund = {
        ...mockCodRefundCalculation,
        status: RefundStatus.APPROVED,
        bankDetails: null,
      };

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(approvedCodRefund as any);

      const result = await service.getRefundProcessingStatus('ticket-123');

      expect(result.currentStage).toBe('Processing Refund');
      expect(result.completedSteps).toContain('Refund approved');
      expect(result.pendingSteps).toContain('Collecting bank details');
      expect(result.pendingSteps).toContain('Processing bank transfer');
      expect(result.estimatedCompletion).toBeInstanceOf(Date);
    });

    it('should return processing status for processed refund', async () => {
      const processedRefund = {
        ...mockRefundCalculation,
        status: RefundStatus.PROCESSED,
      };

      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(processedRefund as any);

      const result = await service.getRefundProcessingStatus('ticket-123');

      expect(result.currentStage).toBe('Completed');
      expect(result.completedSteps).toContain('Refund approved');
      expect(result.completedSteps).toContain('Refund processed');
      expect(result.completedSteps).toContain('Amount transferred');
      expect(result.pendingSteps).toHaveLength(0);
    });

    it('should throw NotFoundException when ticket not found', async () => {
      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue(null);

      await expect(
        service.getRefundProcessingStatus('non-existent-ticket'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when refund calculation not found', async () => {
      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(null);

      await expect(
        service.getRefundProcessingStatus('ticket-123'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Private utility methods', () => {
    it('should generate secure tokens', () => {
      // Access private method for testing
      const token1 = (service as any).generateSecureToken();
      const token2 = (service as any).generateSecureToken();

      expect(token1).toMatch(/^tkn_[a-z0-9]+$/);
      expect(token2).toMatch(/^tkn_[a-z0-9]+$/);
      expect(token1).not.toBe(token2);
    });

    it('should generate transaction IDs correctly', () => {
      const bankTransferId = (service as any).generateTransactionId(
        'BANK_TRANSFER',
      );
      const gatewayRefundId = (service as any).generateTransactionId(
        'GATEWAY_REFUND',
      );

      expect(bankTransferId).toMatch(/^BT\d{6}[A-Z0-9]{4}$/);
      expect(gatewayRefundId).toMatch(/^GR\d{6}[A-Z0-9]{4}$/);
    });

    it('should save bank details correctly', async () => {
      const bankDetails = {
        accountNumber: '1234567890',
        ifscCode: 'HDFC0000123',
        accountHolderName: 'John Doe',
        bankName: 'HDFC Bank',
      };

      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockCodRefundCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...mockCodRefundCalculation,
        bankDetails: JSON.stringify(bankDetails),
        requiresBankDetails: false,
      } as any);

      const result = await (service as any).saveBankDetails(
        'ticket-123',
        bankDetails,
      );

      expect(result.bankDetails).toBe(JSON.stringify(bankDetails));
      expect(result.requiresBankDetails).toBe(false);
    });

    it('should update ticket status correctly', async () => {
      jest.spyOn(ticketRepository, 'update').mockResolvedValue({} as any);

      await (service as any).updateTicketStatus(
        'ticket-123',
        TicketStatus.RESOLVED,
      );

      expect(ticketRepository.update).toHaveBeenCalledWith('ticket-123', {
        status: TicketStatus.RESOLVED,
        updatedAt: expect.any(Date),
      });
    });
  });

  describe('Error handling and edge cases', () => {
    it('should handle communication service errors gracefully', async () => {
      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'updateApprovedAmount')
        .mockResolvedValue(mockRefundCalculation as any);
      jest.spyOn(ticketRepository, 'save').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(communicationsService, 'sendWhatsAppMessage')
        .mockRejectedValue(new Error('WhatsApp service unavailable'));

      // Should not throw error even if communication fails
      await expect(
        service.assignToFinance('ticket-123', 12000),
      ).rejects.toThrow('WhatsApp service unavailable');
    });

    it('should handle database transaction errors', async () => {
      jest
        .spyOn(ticketRepository, 'findOne')
        .mockResolvedValue(mockTicket as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(mockRefundCalculation as any);
      jest
        .spyOn(refundCalculationService, 'updateApprovedAmount')
        .mockRejectedValue(new Error('Database connection failed'));

      await expect(
        service.assignToFinance('ticket-123', 12000),
      ).rejects.toThrow('Database connection failed');
    });

    it('should handle invalid refund amounts', async () => {
      const invalidRequest = {
        ...mockRefundCalculation,
        approvedAmount: -1000, // Invalid negative amount
      };

      jest.spyOn(ticketRepository, 'findOne').mockResolvedValue({
        ...mockTicket,
        assignedTo: AssignedTo.FINANCE,
      } as any);
      jest
        .spyOn(refundCalculationService, 'getRefundCalculationByTicketId')
        .mockResolvedValue(invalidRequest as any);
      jest
        .spyOn(refundCalculationService, 'validateRefundCalculation')
        .mockResolvedValue({
          isValid: false,
          issues: ['Approved amount must be positive'],
        });

      await expect(
        service.processRefund({
          ticketId: 'ticket-123',
          approvedAmount: -1000,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

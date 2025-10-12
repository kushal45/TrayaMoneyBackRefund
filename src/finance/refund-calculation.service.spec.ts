import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { RefundCalculationService } from './refund-calculation.service';
import { RefundCalculation } from '../tickets/entities/refund-calculation.entity';
import { Order } from '../orders/entities/order.entity';
import { User } from '../users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { OrderStatus, PaymentMethod, RefundStatus } from '../common/enums';

describe('RefundCalculationService', () => {
  let service: RefundCalculationService;
  let refundCalculationRepository: Repository<RefundCalculation>;
  let orderRepository: Repository<Order>;
  let userRepository: Repository<User>;
  let ticketRepository: Repository<Ticket>;

  const mockUser = {
    id: 'user-123',
    name: 'John Doe',
    email: 'john@example.com',
    phone: '+919876543210',
  };

  const mockDeliveredOrders = [
    {
      id: 'order-1',
      userId: 'user-123',
      orderNumber: 'ORD-001',
      totalAmount: 5000,
      paymentMethod: PaymentMethod.PREPAID,
      status: OrderStatus.DELIVERED,
      orderDate: '2024-01-15',
      deliveredAt: '2024-01-20',
      productCount: 4,
      isValidKit: true,
    },
    {
      id: 'order-2',
      userId: 'user-123',
      orderNumber: 'ORD-002',
      totalAmount: 7500,
      paymentMethod: PaymentMethod.COD,
      status: OrderStatus.DELIVERED,
      orderDate: '2024-02-15',
      deliveredAt: '2024-02-20',
      productCount: 5,
      isValidKit: true,
    },
    {
      id: 'order-3',
      userId: 'user-123',
      orderNumber: 'ORD-003',
      totalAmount: 3000,
      paymentMethod: PaymentMethod.PREPAID,
      status: OrderStatus.DELIVERED,
      orderDate: '2024-03-15',
      deliveredAt: '2024-03-20',
      productCount: 3,
      isValidKit: true,
    }
  ];

  const mockUndeliveredOrders = [
    {
      id: 'order-4',
      userId: 'user-123',
      orderNumber: 'ORD-004',
      totalAmount: 2000,
      paymentMethod: PaymentMethod.PREPAID,
      status: OrderStatus.PENDING,
      orderDate: '2024-04-15',
      productCount: 2,
      isValidKit: false,
    }
  ];

  const mockPreviousRefunds = [
    {
      id: 'refund-1',
      ticketId: 'ticket-old',
      totalPaid: 8000,
      totalPreviousRefunds: 0,
      eligibleAmount: 8000,
      approvedAmount: 5000,
      status: RefundStatus.PROCESSED,
      processedAt: new Date('2024-01-25'),
    }
  ];

  const mockTickets = [
    {
      id: 'ticket-old',
      userId: 'user-123',
      refundCalculations: [mockPreviousRefunds[0]],
    }
  ];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RefundCalculationService,
        {
          provide: getRepositoryToken(RefundCalculation),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              innerJoin: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              getMany: jest.fn(),
            })),
          },
        },
        {
          provide: getRepositoryToken(Order),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            find: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<RefundCalculationService>(RefundCalculationService);
    refundCalculationRepository = module.get<Repository<RefundCalculation>>(
      getRepositoryToken(RefundCalculation),
    );
    orderRepository = module.get<Repository<Order>>(getRepositoryToken(Order));
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
    ticketRepository = module.get<Repository<Ticket>>(getRepositoryToken(Ticket));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('calculateRefundAmount', () => {
    it('should calculate refund amount correctly for user with orders and no previous refunds', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockImplementation((options: any) => {
        if (options.where.status === OrderStatus.DELIVERED) {
          return Promise.resolve(mockDeliveredOrders as any);
        }
        return Promise.resolve(mockUndeliveredOrders as any);
      });
      jest.spyOn(ticketRepository, 'find').mockResolvedValue([]);
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.totalPaid).toBe(15500); // Sum of delivered orders
      expect(result.totalRefunded).toBe(0); // No previous refunds
      expect(result.eligibleAmount).toBe(15500); // totalPaid - totalRefunded
      expect(result.hasCodOrders).toBe(true); // order-2 is COD
      expect(result.requiresBankDetails).toBe(true); // COD orders require bank details
      expect(result.orderBreakdown).toHaveLength(3);
      expect(result.undeliveredOrders).toHaveLength(1);
    });

    it('should calculate refund amount correctly with previous refunds', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockImplementation((options: any) => {
        if (options.where.status === OrderStatus.DELIVERED) {
          return Promise.resolve(mockDeliveredOrders as any);
        }
        return Promise.resolve([]);
      });
      jest.spyOn(ticketRepository, 'find').mockResolvedValue(mockTickets as any);
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockPreviousRefunds as any),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.totalPaid).toBe(15500);
      expect(result.totalRefunded).toBe(5000); // From mockPreviousRefunds
      expect(result.eligibleAmount).toBe(10500); // 15500 - 5000
      expect(result.refundHistory).toHaveLength(1);
      expect(result.refundHistory[0].amount).toBe(5000);
    });

    it('should handle user with only prepaid orders', async () => {
      const prepaidOrders = mockDeliveredOrders.filter(order => order.paymentMethod === PaymentMethod.PREPAID);
      
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockImplementation((options: any) => {
        if (options.where.status === OrderStatus.DELIVERED) {
          return Promise.resolve(prepaidOrders as any);
        }
        return Promise.resolve([]);
      });
      jest.spyOn(ticketRepository, 'find').mockResolvedValue([]);
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.hasCodOrders).toBe(false);
      expect(result.requiresBankDetails).toBe(false);
      expect(result.totalPaid).toBe(8000); // order-1 + order-3
    });

    it('should throw NotFoundException for non-existent user', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(null);

      await expect(service.calculateRefundAmount('non-existent-user')).rejects.toThrow(
        NotFoundException
      );
    });

    it('should handle user with no orders', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockResolvedValue([]);
      jest.spyOn(ticketRepository, 'find').mockResolvedValue([]);
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.totalPaid).toBe(0);
      expect(result.eligibleAmount).toBe(0);
      expect(result.orderBreakdown).toHaveLength(0);
      expect(result.hasCodOrders).toBe(false);
    });
  });

  describe('createRefundCalculation', () => {
    it('should create new refund calculation', async () => {
      const mockCalculationResult = {
        totalPaid: 15500,
        totalRefunded: 0,
        eligibleAmount: 15500,
        orderBreakdown: [],
        refundHistory: [],
        hasCodOrders: true,
        requiresBankDetails: true,
        undeliveredOrders: [],
      };

      jest.spyOn(service, 'calculateRefundAmount').mockResolvedValue(mockCalculationResult as any);
      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(null);
      const mockCreatedCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        ...mockCalculationResult,
        status: RefundStatus.PENDING,
      };
      jest.spyOn(refundCalculationRepository, 'create').mockReturnValue(mockCreatedCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue(mockCreatedCalculation as any);

      const result = await service.createRefundCalculation('ticket-123', 'user-123');

      expect(result.id).toBe('refund-calc-1');
      expect(result.ticketId).toBe('ticket-123');
      expect(result.eligibleAmount).toBe(15500);
      expect(result.status).toBe(RefundStatus.PENDING);
      expect(refundCalculationRepository.create).toHaveBeenCalled();
      expect(refundCalculationRepository.save).toHaveBeenCalled();
    });

    it('should update existing refund calculation', async () => {
      const existingCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        totalPaid: 10000,
        eligibleAmount: 10000,
      };

      const mockCalculationResult = {
        totalPaid: 15500,
        totalRefunded: 0,
        eligibleAmount: 15500,
        orderBreakdown: [],
        refundHistory: [],
        hasCodOrders: true,
        requiresBankDetails: true,
        undeliveredOrders: [],
      };

      jest.spyOn(service, 'calculateRefundAmount').mockResolvedValue(mockCalculationResult as any);
      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(existingCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...existingCalculation,
        ...mockCalculationResult,
      } as any);

      const result = await service.createRefundCalculation('ticket-123', 'user-123');

      expect(result.eligibleAmount).toBe(15500);
      expect(refundCalculationRepository.save).toHaveBeenCalled();
      expect(refundCalculationRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('updateApprovedAmount', () => {
    it('should update approved amount successfully', async () => {
      const existingCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        eligibleAmount: 15000,
        status: RefundStatus.PENDING,
      };

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(existingCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...existingCalculation,
        approvedAmount: 12000,
        status: RefundStatus.APPROVED,
        processingNotes: 'Partial approval',
      } as any);

      const result = await service.updateApprovedAmount('ticket-123', 12000, 'Partial approval');

      expect(result.approvedAmount).toBe(12000);
      expect(result.status).toBe(RefundStatus.APPROVED);
      expect(result.processingNotes).toBe('Partial approval');
    });

    it('should throw NotFoundException when refund calculation not found', async () => {
      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(null);

      await expect(
        service.updateApprovedAmount('non-existent-ticket', 10000)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('markAsProcessed', () => {
    it('should mark refund as processed with transaction ID', async () => {
      const existingCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        status: RefundStatus.APPROVED,
      };

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(existingCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...existingCalculation,
        status: RefundStatus.PROCESSED,
        transactionId: 'TXN123456',
        processedAt: expect.any(Date),
      } as any);

      const result = await service.markAsProcessed('ticket-123', 'TXN123456');

      expect(result.status).toBe(RefundStatus.PROCESSED);
      expect(result.transactionId).toBe('TXN123456');
      expect(result.processedAt).toBeDefined();
    });

    it('should mark refund as processed with bank details for COD', async () => {
      const existingCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        status: RefundStatus.APPROVED,
        hasCodOrders: true,
      };

      const bankDetails = JSON.stringify({
        accountNumber: '1234567890',
        ifscCode: 'HDFC0000123',
        accountHolderName: 'John Doe',
        bankName: 'HDFC Bank',
      });

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(existingCalculation as any);
      jest.spyOn(refundCalculationRepository, 'save').mockResolvedValue({
        ...existingCalculation,
        status: RefundStatus.PROCESSED,
        transactionId: 'BT123456',
        bankDetails,
        processedAt: expect.any(Date),
      } as any);

      const result = await service.markAsProcessed('ticket-123', 'BT123456', bankDetails);

      expect(result.status).toBe(RefundStatus.PROCESSED);
      expect(result.transactionId).toBe('BT123456');
      expect(result.bankDetails).toBe(bankDetails);
    });
  });

  describe('getTransactionHistory', () => {
    it('should return complete transaction history for user', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockResolvedValue([...mockDeliveredOrders, ...mockUndeliveredOrders] as any);
      jest.spyOn(service, 'getPreviousRefunds' as any).mockResolvedValue(mockPreviousRefunds);

      const result = await service.getTransactionHistory('user-123');

      expect(result.userId).toBe('user-123');
      expect(result.orders).toHaveLength(4); // 3 delivered + 1 undelivered
      expect(result.refunds).toHaveLength(1);
      expect(result.summary.totalOrdered).toBe(17500); // All orders
      expect(result.summary.totalDelivered).toBe(15500); // Only delivered orders
      expect(result.summary.totalRefunded).toBe(5000); // From processed refunds
      expect(result.summary.netAmount).toBe(10500); // delivered - refunded
      expect(result.summary.codOrdersCount).toBe(1);
      expect(result.summary.prepaidOrdersCount).toBe(3);
    });

    it('should throw NotFoundException for non-existent user in transaction history', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(null);

      await expect(service.getTransactionHistory('non-existent-user')).rejects.toThrow(
        NotFoundException
      );
    });
  });

  describe('validateRefundCalculation', () => {
    it('should validate successful refund calculation', async () => {
      const validCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        eligibleAmount: 15000,
        approvedAmount: 12000,
        hasCodOrders: false,
        requiresBankDetails: false,
        status: RefundStatus.APPROVED,
      };

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(validCalculation as any);

      const result = await service.validateRefundCalculation('ticket-123');

      expect(result.isValid).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.calculation).toBeDefined();
    });

    it('should detect validation issues', async () => {
      const invalidCalculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        eligibleAmount: 0, // Invalid: should be > 0
        approvedAmount: 15000, // Invalid: exceeds eligible amount
        hasCodOrders: true,
        requiresBankDetails: true,
        bankDetails: null, // Invalid: missing bank details for COD
        status: RefundStatus.APPROVED,
      };

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(invalidCalculation as any);

      const result = await service.validateRefundCalculation('ticket-123');

      expect(result.isValid).toBe(false);
      expect(result.issues).toContain('Eligible amount must be greater than zero');
      expect(result.issues).toContain('Approved amount cannot exceed eligible amount');
      expect(result.issues).toContain('Bank details required for COD order refunds');
    });

    it('should handle missing refund calculation', async () => {
      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(null);

      const result = await service.validateRefundCalculation('non-existent-ticket');

      expect(result.isValid).toBe(false);
      expect(result.issues).toContain('Refund calculation not found for this ticket');
    });
  });

  describe('getRefundCalculationByTicketId', () => {
    it('should return refund calculation for valid ticket', async () => {
      const calculation = {
        id: 'refund-calc-1',
        ticketId: 'ticket-123',
        eligibleAmount: 15000,
      };

      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(calculation as any);

      const result = await service.getRefundCalculationByTicketId('ticket-123');

      expect(result).toBeDefined();
      expect(result.ticketId).toBe('ticket-123');
    });

    it('should return null for non-existent ticket', async () => {
      jest.spyOn(refundCalculationRepository, 'findOne').mockResolvedValue(null);

      const result = await service.getRefundCalculationByTicketId('non-existent-ticket');

      expect(result).toBeNull();
    });
  });

  describe('Edge cases and error handling', () => {
    it('should handle calculation with zero eligible amount', async () => {
      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockImplementation((options: any) => {
        if (options.where.status === OrderStatus.DELIVERED) {
          return Promise.resolve(mockDeliveredOrders as any);
        }
        return Promise.resolve([]);
      });
      
      // Mock scenario where previous refunds equal total paid
      const largeRefund = [{
        ...mockPreviousRefunds[0],
        approvedAmount: 15500, // Equal to total paid
      }];
      
      jest.spyOn(ticketRepository, 'find').mockResolvedValue([{
        id: 'ticket-old',
        userId: 'user-123',
        refundCalculations: largeRefund,
      }] as any);
      
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(largeRefund),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.eligibleAmount).toBe(0); // Math.max(0, totalPaid - totalRefunded)
      expect(result.totalRefunded).toBe(15500);
    });

    it('should handle mixed payment methods correctly', async () => {
      const mixedOrders = [
        { ...mockDeliveredOrders[0], paymentMethod: PaymentMethod.PREPAID },
        { ...mockDeliveredOrders[1], paymentMethod: PaymentMethod.COD },
      ];

      jest.spyOn(userRepository, 'findOne').mockResolvedValue(mockUser as any);
      jest.spyOn(orderRepository, 'find').mockImplementation((options: any) => {
        if (options.where.status === OrderStatus.DELIVERED) {
          return Promise.resolve(mixedOrders as any);
        }
        return Promise.resolve([]);
      });
      jest.spyOn(ticketRepository, 'find').mockResolvedValue([]);
      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(refundCalculationRepository, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.calculateRefundAmount('user-123');

      expect(result.hasCodOrders).toBe(true);
      expect(result.requiresBankDetails).toBe(true);
      expect(result.totalPaid).toBe(12500); // Sum of mixed orders
    });
  });
});
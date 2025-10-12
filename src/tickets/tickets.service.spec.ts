import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { Ticket } from './entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import type { IEligibilityService, EligibilityAssessment } from '../eligibility/interfaces/eligibility.interfaces';
import { 
  TicketStatus, 
  TicketCategory, 
  TicketSource,
  AssignedTo,
  DoctorVerdict,
  ComplaintsVerdict
} from '../common/enums';
import { CreateRefundRequestDto, UpdateVerdictDto } from './dto';

describe('TicketsService', () => {
  let service: TicketsService;
  let ticketRepository: Repository<Ticket>;
  let userRepository: Repository<User>;
  let eligibilityService: IEligibilityService;

  const mockTicketRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
  };

  const mockEligibilityService = {
    checkEligibility: jest.fn(),
  };

  const mockUser = {
    id: 'test-user-id',
    name: 'Test User',
    email: 'test@example.com',
  };

  const mockEligibilityAssessment: EligibilityAssessment = {
    userId: 'test-user-id',
    isEligible: true,
    category: TicketCategory.A,
    overallScore: 85,
    eligibilityLevel: 'FULLY_ELIGIBLE' as any,
    ruleResults: [],
    ineligibilityReasons: [],
    assessedAt: new Date(),
    context: {} as any,
  };

  const mockTicket = {
    id: 'test-ticket-id',
    ticketId: 'TKT-202412-000001',
    userId: 'test-user-id',
    source: TicketSource.APP,
    status: TicketStatus.CREATED,
    category: TicketCategory.A,
    reason: 'Not seeing results after 6 months',
    eligibilityDetails: JSON.stringify(mockEligibilityAssessment),
    estimatedTatHours: 24,
    createdAt: new Date(),
    updatedAt: new Date(),
    freeKitsPrescribed: 0,
    requiresBankDetails: false,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        {
          provide: getRepositoryToken(Ticket),
          useValue: mockTicketRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: 'EligibilityService',
          useValue: mockEligibilityService,
        },
      ],
    }).compile();

    service = module.get<TicketsService>(TicketsService);
    ticketRepository = module.get<Repository<Ticket>>(getRepositoryToken(Ticket));
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
    eligibilityService = module.get<IEligibilityService>('EligibilityService');
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('createRefundRequest', () => {
    const createRefundRequestDto: CreateRefundRequestDto = {
      userId: 'test-user-id',
      source: TicketSource.APP,
      reason: 'Not seeing results after 6 months',
    };

    it('should create a refund request successfully', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockEligibilityService.checkEligibility.mockResolvedValue(mockEligibilityAssessment);
      mockTicketRepository.count.mockResolvedValue(0);
      mockTicketRepository.create.mockReturnValue(mockTicket);
      mockTicketRepository.save.mockResolvedValue(mockTicket);

      const result = await service.createRefundRequest(createRefundRequestDto);

      expect(result).toEqual({
        id: mockTicket.id,
        ticketId: mockTicket.ticketId,
        status: TicketStatus.CREATED,
        category: TicketCategory.A,
        estimatedTatHours: 24,
        message: expect.stringContaining('Refund request ticket created successfully'),
      });
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: createRefundRequestDto.userId } });
      expect(mockEligibilityService.checkEligibility).toHaveBeenCalledWith(createRefundRequestDto.userId);
      expect(mockTicketRepository.create).toHaveBeenCalled();
      expect(mockTicketRepository.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(service.createRefundRequest(createRefundRequestDto))
        .rejects.toThrow(NotFoundException);
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: createRefundRequestDto.userId } });
    });

    it('should throw BadRequestException if eligibility check fails', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockEligibilityService.checkEligibility.mockRejectedValue(new Error('Eligibility check failed'));

      await expect(service.createRefundRequest(createRefundRequestDto))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('getTickets', () => {
    it('should return paginated tickets list', async () => {
      const filters = { page: 1, limit: 10 };
      const tickets = [mockTicket];
      mockTicketRepository.findAndCount.mockResolvedValue([tickets, 1]);

      const result = await service.getTickets(filters);

      expect(result).toEqual({
        tickets: expect.arrayContaining([
          expect.objectContaining({
            id: mockTicket.id,
            ticketId: mockTicket.ticketId,
            status: mockTicket.status,
            category: mockTicket.category,
          }),
        ]),
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      expect(mockTicketRepository.findAndCount).toHaveBeenCalled();
    });

    it('should apply filters correctly', async () => {
      const filters = { 
        category: TicketCategory.A, 
        status: TicketStatus.CREATED,
        page: 1, 
        limit: 10 
      };
      mockTicketRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.getTickets(filters);

      expect(mockTicketRepository.findAndCount).toHaveBeenCalledWith({
        where: {
          category: TicketCategory.A,
          status: TicketStatus.CREATED,
        },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 10,
        relations: ['user'],
      });
    });
  });

  describe('getTicketById', () => {
    it('should return ticket details', async () => {
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);

      const result = await service.getTicketById('test-ticket-id');

      expect(result).toEqual(expect.objectContaining({
        id: mockTicket.id,
        ticketId: mockTicket.ticketId,
        userId: mockTicket.userId,
        status: mockTicket.status,
        category: mockTicket.category,
      }));
      expect(mockTicketRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'test-ticket-id' },
        relations: ['user', 'communications', 'refundCalculations'],
      });
    });

    it('should throw NotFoundException if ticket not found', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await expect(service.getTicketById('non-existent-id'))
        .rejects.toThrow(NotFoundException);
    });
  });

  describe('assignTicket', () => {
    it('should assign Category A ticket to doctor', async () => {
      const ticketWithoutAssignment = { ...mockTicket, assignedTo: null };
      const assignedTicket = { ...mockTicket, status: TicketStatus.ASSIGNED, assignedTo: AssignedTo.DOCTOR };
      
      mockTicketRepository.findOne
        .mockResolvedValueOnce(ticketWithoutAssignment)
        .mockResolvedValueOnce(assignedTicket);

      const result = await service.assignTicket('test-ticket-id');

      expect(result).toEqual({
        id: assignedTicket.id,
        ticketId: assignedTicket.ticketId,
        status: TicketStatus.ASSIGNED,
        assignedTo: AssignedTo.DOCTOR,
        message: expect.stringContaining('successfully assigned to DOCTOR'),
      });
      expect(mockTicketRepository.update).toHaveBeenCalledWith('test-ticket-id', {
        assignedTo: AssignedTo.DOCTOR,
        status: TicketStatus.ASSIGNED,
      });
    });

    it('should assign Category B ticket to complaints', async () => {
      const categoryBTicket = { ...mockTicket, category: TicketCategory.B, assignedTo: null };
      const assignedTicket = { ...categoryBTicket, status: TicketStatus.ASSIGNED, assignedTo: AssignedTo.COMPLAINTS };
      
      mockTicketRepository.findOne
        .mockResolvedValueOnce(categoryBTicket)
        .mockResolvedValueOnce(assignedTicket);

      const result = await service.assignTicket('test-ticket-id');

      expect(result.assignedTo).toBe(AssignedTo.COMPLAINTS);
      expect(mockTicketRepository.update).toHaveBeenCalledWith('test-ticket-id', {
        assignedTo: AssignedTo.COMPLAINTS,
        status: TicketStatus.ASSIGNED,
      });
    });

    it('should throw NotFoundException if ticket not found', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await expect(service.assignTicket('non-existent-id'))
        .rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if ticket already assigned', async () => {
      const assignedTicket = { ...mockTicket, status: TicketStatus.ASSIGNED };
      mockTicketRepository.findOne.mockResolvedValue(assignedTicket);

      await expect(service.assignTicket('test-ticket-id'))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('updateVerdict', () => {
    const updateVerdictDto: UpdateVerdictDto = {
      doctorVerdict: DoctorVerdict.APPROVED,
      doctorComments: 'Approved for refund',
      approvedRefundAmount: 5000,
    };

    it('should update verdict and resolve ticket', async () => {
      const assignedTicket = { ...mockTicket, status: TicketStatus.ASSIGNED };
      const resolvedTicket = {
        ...assignedTicket,
        ...updateVerdictDto,
        status: TicketStatus.RESOLVED,
        resolvedAt: expect.any(Date),
      };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(assignedTicket)
        .mockResolvedValueOnce(resolvedTicket);

      jest.spyOn(service, 'getTicketById').mockResolvedValue(resolvedTicket as any);

      const result = await service.updateVerdict('test-ticket-id', updateVerdictDto);

      expect(mockTicketRepository.update).toHaveBeenCalledWith('test-ticket-id', expect.objectContaining({
        status: TicketStatus.RESOLVED,
        doctorVerdict: DoctorVerdict.APPROVED,
        resolvedAt: expect.any(Date),
      }));
    });

    it('should reject ticket with rejection verdict', async () => {
      // Clear any previous mock state and reset all mocks
      jest.clearAllMocks();
      jest.resetAllMocks();
      
      const rejectionDto: UpdateVerdictDto = {
        doctorVerdict: DoctorVerdict.REJECTED,
        doctorComments: 'Treatment not complete',
        rejectionReason: 'Insufficient treatment duration',
      };

      // Create a completely fresh ticket object for this test
      const freshAssignedTicket = {
        id: 'test-ticket-id-2',
        ticketId: 'TKT-202412-000002',
        userId: 'test-user-id',
        source: TicketSource.APP,
        status: TicketStatus.ASSIGNED,
        category: TicketCategory.A,
        reason: 'Not seeing results after 6 months',
      };
      
      // Completely reset the mock and set new implementation
      mockTicketRepository.findOne = jest.fn().mockResolvedValueOnce(freshAssignedTicket);
      mockTicketRepository.update = jest.fn();
      
      jest.spyOn(service, 'getTicketById').mockResolvedValue({} as any);

      await service.updateVerdict('test-ticket-id', rejectionDto);

      expect(mockTicketRepository.update).toHaveBeenCalledWith('test-ticket-id', expect.objectContaining({
        status: TicketStatus.REJECTED,
        doctorVerdict: DoctorVerdict.REJECTED,
        resolvedAt: expect.any(Date),
      }));
    });

    it('should throw NotFoundException if ticket not found', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await expect(service.updateVerdict('non-existent-id', updateVerdictDto))
        .rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException for invalid status', async () => {
      const resolvedTicket = { ...mockTicket, status: TicketStatus.RESOLVED };
      mockTicketRepository.findOne.mockResolvedValue(resolvedTicket);

      await expect(service.updateVerdict('test-ticket-id', updateVerdictDto))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('validateStatusTransition', () => {
    it('should validate correct status transitions', () => {
      expect(service.validateStatusTransition(TicketStatus.CREATED, TicketStatus.ASSIGNED)).toBe(true);
      expect(service.validateStatusTransition(TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS)).toBe(true);
      expect(service.validateStatusTransition(TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED)).toBe(true);
    });

    it('should reject invalid status transitions', () => {
      expect(service.validateStatusTransition(TicketStatus.RESOLVED, TicketStatus.CREATED)).toBe(false);
      expect(service.validateStatusTransition(TicketStatus.CREATED, TicketStatus.RESOLVED)).toBe(false);
    });
  });

  describe('generateTicketId', () => {
    it('should generate unique ticket ID', async () => {
      mockTicketRepository.count.mockResolvedValue(5);

      const ticketId = await service.generateTicketId();

      expect(ticketId).toMatch(/^TKT-\d{6}-\d{6}$/);
      expect(ticketId).toContain('000006'); // count + 1
    });
  });
});
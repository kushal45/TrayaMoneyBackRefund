import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { Ticket } from './entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { 
  TicketStatus, 
  TicketCategory, 
  TicketSource,
  AssignedTo,
  DoctorVerdict
} from '../common/enums';
import type { IEligibilityService } from '../eligibility/interfaces/eligibility.interfaces';

describe('TicketsController (Integration)', () => {
  let app: INestApplication;
  let ticketsService: TicketsService;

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
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Test User',
    email: 'test@example.com',
  };

  const mockTicket = {
    id: '123e4567-e89b-12d3-a456-426614174001',
    ticketId: 'TKT-202412-000001',
    userId: '123e4567-e89b-12d3-a456-426614174000',
    source: TicketSource.APP,
    status: TicketStatus.CREATED,
    category: TicketCategory.A,
    reason: 'Not seeing results after 6 months',
    eligibilityDetails: JSON.stringify({ isEligible: true, category: TicketCategory.A }),
    estimatedTatHours: 24,
    createdAt: new Date(),
    updatedAt: new Date(),
    freeKitsPrescribed: 0,
    requiresBankDetails: false,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TicketsController],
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

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    ticketsService = module.get<TicketsService>(TicketsService);
    await app.init();
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await app.close();
  });

  describe('POST /tickets/refund', () => {
    const createRefundRequestDto = {
      userId: '123e4567-e89b-12d3-a456-426614174000',
      source: TicketSource.APP,
      reason: 'Not seeing results after 6 months of treatment',
    };

    it('should create a refund request successfully', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockEligibilityService.checkEligibility.mockResolvedValue({
        isEligible: true,
        category: TicketCategory.A,
      });
      mockTicketRepository.count.mockResolvedValue(0);
      mockTicketRepository.create.mockReturnValue(mockTicket);
      mockTicketRepository.save.mockResolvedValue(mockTicket);

      const response = await request(app.getHttpServer())
        .post('/tickets/refund')
        .send(createRefundRequestDto)
        .expect(201);

      expect(response.body).toEqual(expect.objectContaining({
        id: mockTicket.id,
        ticketId: mockTicket.ticketId,
        status: TicketStatus.CREATED,
        category: TicketCategory.A,
        estimatedTatHours: 24,
        message: expect.stringContaining('Refund request ticket created successfully'),
      }));
    });

    it('should return 400 for invalid request data', async () => {
      const invalidRequest = {
        userId: 'invalid-uuid',
        source: 'INVALID_SOURCE',
        reason: 'Too short',
      };

      await request(app.getHttpServer())
        .post('/tickets/refund')
        .send(invalidRequest)
        .expect(400);
    });

    it('should return 404 when user not found', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await request(app.getHttpServer())
        .post('/tickets/refund')
        .send(createRefundRequestDto)
        .expect(404);
    });
  });

  describe('GET /tickets', () => {
    it('should return paginated tickets list', async () => {
      const tickets = [mockTicket];
      mockTicketRepository.findAndCount.mockResolvedValue([tickets, 1]);

      const response = await request(app.getHttpServer())
        .get('/tickets')
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body).toEqual(expect.objectContaining({
        tickets: expect.arrayContaining([
          expect.objectContaining({
            id: mockTicket.id,
            ticketId: mockTicket.ticketId,
            status: mockTicket.status,
          }),
        ]),
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      }));
    });

    it('should apply filters correctly', async () => {
      mockTicketRepository.findAndCount.mockResolvedValue([[], 0]);

      await request(app.getHttpServer())
        .get('/tickets')
        .query({ 
          category: TicketCategory.A, 
          status: TicketStatus.CREATED,
          page: 1,
          limit: 5 
        })
        .expect(200);

      expect(mockTicketRepository.findAndCount).toHaveBeenCalledWith({
        where: {
          category: TicketCategory.A,
          status: TicketStatus.CREATED,
        },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 5,
        relations: ['user'],
      });
    });

    it('should return 400 for invalid query parameters', async () => {
      await request(app.getHttpServer())
        .get('/tickets')
        .query({ 
          page: 'invalid',
          limit: -5,
          category: 'INVALID_CATEGORY'
        })
        .expect(400);
    });
  });

  describe('GET /tickets/health', () => {
    it('should return health check status', async () => {
      const response = await request(app.getHttpServer())
        .get('/tickets/health')
        .expect(200);

      expect(response.body).toEqual({
        status: 'OK',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /tickets/:id', () => {
    it('should return ticket details', async () => {
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);

      const response = await request(app.getHttpServer())
        .get(`/tickets/${mockTicket.id}`)
        .expect(200);

      expect(response.body).toEqual(expect.objectContaining({
        id: mockTicket.id,
        ticketId: mockTicket.ticketId,
        userId: mockTicket.userId,
        status: mockTicket.status,
        category: mockTicket.category,
      }));
    });

    it('should return 404 for non-existent ticket', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await request(app.getHttpServer())
        .get('/tickets/123e4567-e89b-12d3-a456-426614174999')
        .expect(404);
    });

    it('should return 400 for invalid UUID', async () => {
      await request(app.getHttpServer())
        .get('/tickets/invalid-uuid')
        .expect(400);
    });
  });

  describe('PATCH /tickets/:id/assign', () => {
    it('should assign ticket successfully', async () => {
      const assignedTicket = { 
        ...mockTicket, 
        status: TicketStatus.ASSIGNED, 
        assignedTo: AssignedTo.DOCTOR 
      };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(mockTicket)
        .mockResolvedValueOnce(assignedTicket);

      const response = await request(app.getHttpServer())
        .patch(`/tickets/${mockTicket.id}/assign`)
        .expect(200);

      expect(response.body).toEqual(expect.objectContaining({
        id: mockTicket.id,
        ticketId: mockTicket.ticketId,
        status: TicketStatus.ASSIGNED,
        assignedTo: AssignedTo.DOCTOR,
        message: expect.stringContaining('successfully assigned'),
      }));
    });

    it('should return 404 for non-existent ticket', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await request(app.getHttpServer())
        .patch('/tickets/123e4567-e89b-12d3-a456-426614174999/assign')
        .expect(404);
    });

    it('should return 400 for ticket that cannot be assigned', async () => {
      const assignedTicket = { ...mockTicket, status: TicketStatus.ASSIGNED };
      mockTicketRepository.findOne.mockResolvedValue(assignedTicket);

      await request(app.getHttpServer())
        .patch(`/tickets/${mockTicket.id}/assign`)
        .expect(400);
    });
  });

  describe('PATCH /tickets/:id/verdict', () => {
    const updateVerdictDto = {
      doctorVerdict: DoctorVerdict.APPROVED,
      doctorComments: 'Approved for refund',
      approvedRefundAmount: 5000,
    };

    it('should update verdict successfully', async () => {
      const assignedTicket = { ...mockTicket, status: TicketStatus.ASSIGNED };
      const resolvedTicket = {
        ...assignedTicket,
        ...updateVerdictDto,
        status: TicketStatus.RESOLVED,
        resolvedAt: new Date(),
      };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(assignedTicket)
        .mockResolvedValueOnce(resolvedTicket);

      const response = await request(app.getHttpServer())
        .patch(`/tickets/${mockTicket.id}/verdict`)
        .send(updateVerdictDto)
        .expect(200);

      expect(response.body).toEqual(expect.objectContaining({
        id: resolvedTicket.id,
        doctorVerdict: DoctorVerdict.APPROVED,
        status: TicketStatus.RESOLVED,
      }));
    });

    it('should return 400 for invalid verdict data', async () => {
      const invalidVerdict = {
        doctorVerdict: 'INVALID_VERDICT',
        approvedRefundAmount: -100,
        freeKitsPrescribed: 10, // exceeds maximum
      };

      await request(app.getHttpServer())
        .patch(`/tickets/${mockTicket.id}/verdict`)
        .send(invalidVerdict)
        .expect(400);
    });

    it('should return 404 for non-existent ticket', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);

      await request(app.getHttpServer())
        .patch('/tickets/123e4567-e89b-12d3-a456-426614174999/verdict')
        .send(updateVerdictDto)
        .expect(404);
    });

    it('should return 400 for ticket in invalid status', async () => {
      const resolvedTicket = { ...mockTicket, status: TicketStatus.RESOLVED };
      mockTicketRepository.findOne.mockResolvedValue(resolvedTicket);

      await request(app.getHttpServer())
        .patch(`/tickets/${mockTicket.id}/verdict`)
        .send(updateVerdictDto)
        .expect(400);
    });
  });

  describe('Error handling', () => {
    it('should handle service errors gracefully', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockEligibilityService.checkEligibility.mockRejectedValue(new Error('Service unavailable'));

      await request(app.getHttpServer())
        .post('/tickets/refund')
        .send({
          userId: '123e4567-e89b-12d3-a456-426614174000',
          source: TicketSource.APP,
          reason: 'Not seeing results after 6 months of treatment',
        })
        .expect(400);
    });

    it('should validate request body structure', async () => {
      await request(app.getHttpServer())
        .post('/tickets/refund')
        .send({})
        .expect(400);
    });

    it('should handle malformed JSON gracefully', async () => {
      await request(app.getHttpServer())
        .post('/tickets/refund')
        .send('invalid json')
        .expect(400);
    });
  });
});
import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  WorkflowOrchestrator,
  StartWorkflowCommand,
  CategoryAssignmentCommand,
  DoctorAssignmentCommand,
  ComplaintsAssignmentCommand,
  DoctorConsultationCommand,
  ComplaintsReviewCommand,
  FinanceProcessingCommand,
} from './workflow-orchestrator';
import { WorkflowStateMachine } from '../state-machine/workflow-state-machine';
import { Ticket } from '../../tickets/entities/ticket.entity';
import { EligibilityService } from '../../eligibility/eligibility.service';
import { DoctorService } from '../../doctor/doctor.service';
import { ComplaintsService } from '../../complaints/complaints.service';
import { FinanceService } from '../../finance/finance.service';
import { CommunicationsService } from '../../communications/communications.service';
import {
  WorkflowState,
  WorkflowEvent,
  WorkflowContext,
} from '../interfaces/workflow.interfaces';

describe('WorkflowOrchestrator', () => {
  let orchestrator: WorkflowOrchestrator;
  let stateMachine: jest.Mocked<WorkflowStateMachine>;
  let ticketRepository: jest.Mocked<Repository<Ticket>>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let eligibilityService: jest.Mocked<EligibilityService>;
  let doctorService: jest.Mocked<DoctorService>;
  let complaintsService: jest.Mocked<ComplaintsService>;
  let financeService: jest.Mocked<FinanceService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  // Command instances
  let startWorkflowCommand: StartWorkflowCommand;
  let categoryAssignmentCommand: CategoryAssignmentCommand;
  let doctorAssignmentCommand: DoctorAssignmentCommand;
  let complaintsAssignmentCommand: ComplaintsAssignmentCommand;
  let doctorConsultationCommand: DoctorConsultationCommand;
  let complaintsReviewCommand: ComplaintsReviewCommand;
  let financeProcessingCommand: FinanceProcessingCommand;

  beforeEach(async () => {
    const mockStateMachine = {
      canTransition: jest.fn(),
      transition: jest.fn(),
    };

    const mockTicketRepository = {
      findOne: jest.fn(),
      update: jest.fn(),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const mockEligibilityService = {
      checkEligibility: jest.fn(),
    };

    const mockDoctorService = {
      assignTicket: jest.fn(),
      scheduleConsultation: jest.fn(),
      processConsultation: jest.fn(),
      simulateConsultation: jest.fn(),
    };

    const mockComplaintsService = {
      assignToComplaintsTeam: jest.fn(),
      startReview: jest.fn(),
      processConsultation: jest.fn(),
    };

    const mockFinanceService = {
      processRefund: jest.fn(),
    };

    const mockCommunicationsService = {
      sendWhatsAppMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowOrchestrator,
        StartWorkflowCommand,
        CategoryAssignmentCommand,
        DoctorAssignmentCommand,
        ComplaintsAssignmentCommand,
        DoctorConsultationCommand,
        ComplaintsReviewCommand,
        FinanceProcessingCommand,
        { provide: WorkflowStateMachine, useValue: mockStateMachine },
        { provide: getRepositoryToken(Ticket), useValue: mockTicketRepository },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: EligibilityService, useValue: mockEligibilityService },
        { provide: DoctorService, useValue: mockDoctorService },
        { provide: ComplaintsService, useValue: mockComplaintsService },
        { provide: FinanceService, useValue: mockFinanceService },
        { provide: CommunicationsService, useValue: mockCommunicationsService },
      ],
    }).compile();

    orchestrator = module.get<WorkflowOrchestrator>(WorkflowOrchestrator);
    stateMachine = module.get(WorkflowStateMachine);
    ticketRepository = module.get(getRepositoryToken(Ticket));
    eventEmitter = module.get(EventEmitter2);
    eligibilityService = module.get(EligibilityService);
    doctorService = module.get(DoctorService);
    complaintsService = module.get(ComplaintsService);
    financeService = module.get(FinanceService);
    communicationsService = module.get(CommunicationsService);

    // Get command instances
    startWorkflowCommand = module.get(StartWorkflowCommand);
    categoryAssignmentCommand = module.get(CategoryAssignmentCommand);
    doctorAssignmentCommand = module.get(DoctorAssignmentCommand);
    complaintsAssignmentCommand = module.get(ComplaintsAssignmentCommand);
    doctorConsultationCommand = module.get(DoctorConsultationCommand);
    complaintsReviewCommand = module.get(ComplaintsReviewCommand);
    financeProcessingCommand = module.get(FinanceProcessingCommand);
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(orchestrator).toBeDefined();
    });

    it('should have all command instances', () => {
      expect(startWorkflowCommand).toBeDefined();
      expect(categoryAssignmentCommand).toBeDefined();
      expect(doctorAssignmentCommand).toBeDefined();
      expect(complaintsAssignmentCommand).toBeDefined();
      expect(doctorConsultationCommand).toBeDefined();
      expect(complaintsReviewCommand).toBeDefined();
      expect(financeProcessingCommand).toBeDefined();
    });
  });

  describe('startWorkflow', () => {
    it('should create initial workflow context and start processing', async () => {
      const ticketId = 'test-ticket-id';
      const userId = 'test-user-id';

      // Allow only the first transition (START_REFUND_REQUEST) to avoid infinite auto-advance
      stateMachine.canTransition.mockImplementation((event: any) => {
        return event === WorkflowEvent.START_REFUND_REQUEST;
      });
      stateMachine.transition.mockResolvedValue({
        ticketId,
        userId,
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        communicationAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: true,
      } as any);

      ticketRepository.update.mockResolvedValue(undefined as any);

      const result = await orchestrator.startWorkflow(ticketId, userId);

      expect(result).toBeDefined();
      expect(result.ticketId).toBe(ticketId);
      expect(result.userId).toBe(userId);
      expect(result.currentState).toBe(WorkflowState.ELIGIBILITY_CHECK);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.started',
        expect.any(Object),
      );
    });

    it('should handle errors during workflow start', async () => {
      const ticketId = 'test-ticket-id';
      const userId = 'test-user-id';

      eligibilityService.checkEligibility.mockRejectedValue(
        new Error('Eligibility check failed'),
      );
      // Allow only the first transition (START_REFUND_REQUEST)
      stateMachine.canTransition.mockImplementation((event: any) => {
        return event === WorkflowEvent.START_REFUND_REQUEST;
      });
      stateMachine.transition.mockResolvedValue({
        ticketId,
        userId,
        currentState: WorkflowState.FAILED,
        errors: [
          {
            timestamp: new Date(),
            state: WorkflowState.INITIAL,
            event: WorkflowEvent.START_REFUND_REQUEST,
            error: 'Eligibility check failed',
            retryCount: 0,
            canRetry: true,
          },
        ],
        metadata: {},
        communicationAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await orchestrator.startWorkflow(ticketId, userId);

      expect(result.currentState).toBe(WorkflowState.FAILED);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.error',
        expect.any(Object),
      );
    });
  });

  describe('processEvent', () => {
    let mockContext: WorkflowContext;

    beforeEach(() => {
      mockContext = {
        ticketId: 'test-ticket-id',
        userId: 'test-user-id',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        communicationAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    it('should process valid events successfully', async () => {
      // Allow only the first transition to prevent automatic recursion
      stateMachine.canTransition
        .mockReturnValueOnce(true)
        .mockReturnValue(false);
      stateMachine.transition.mockResolvedValue({
        ...mockContext,
        currentState: WorkflowState.CATEGORY_ASSIGNMENT,
      });

      ticketRepository.update.mockResolvedValue(undefined as any);

      const result = await orchestrator.processEvent(
        WorkflowEvent.ELIGIBILITY_CHECKED,
        mockContext,
      );

      expect(result.currentState).toBe(WorkflowState.CATEGORY_ASSIGNMENT);
      expect(stateMachine.transition).toHaveBeenCalledWith(
        WorkflowEvent.ELIGIBILITY_CHECKED,
        mockContext,
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.state.changed',
        expect.any(Object),
      );
    });

    it('should reject invalid transitions', async () => {
      stateMachine.canTransition.mockReturnValue(false);

      const result = await orchestrator.processEvent(
        WorkflowEvent.REFUND_PROCESSED,
        mockContext,
      );

      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].error).toContain('Invalid transition');
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.error',
        expect.any(Object),
      );
    });

    it('should handle command execution before state transition', async () => {
      mockContext.currentState = WorkflowState.CATEGORY_ASSIGNMENT;

      // Allow only the first transition to the next state
      stateMachine.canTransition
        .mockReturnValueOnce(true)
        .mockReturnValue(false);
      stateMachine.transition.mockResolvedValue({
        ...mockContext,
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        category: 'A' as any,
      });

      ticketRepository.update.mockResolvedValue(undefined as any);

      const result = await orchestrator.processEvent(
        WorkflowEvent.CATEGORY_ASSIGNED,
        mockContext,
      );

      expect(result.category).toBe('A');
    });

    it('should continue with automatic events', async () => {
      // Allow exactly two transitions, then stop
      stateMachine.canTransition
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValue(false);
      stateMachine.transition
        .mockResolvedValueOnce({
          ...mockContext,
          currentState: WorkflowState.CATEGORY_ASSIGNMENT,
        })
        .mockResolvedValueOnce({
          ...mockContext,
          currentState: WorkflowState.DOCTOR_ASSIGNMENT,
          category: 'A' as any,
        });

      ticketRepository.update.mockResolvedValue(undefined as any);

      const result = await orchestrator.processEvent(
        WorkflowEvent.ELIGIBILITY_CHECKED,
        mockContext,
      );

      // Should process both ELIGIBILITY_CHECKED and CATEGORY_ASSIGNED automatically
      expect(stateMachine.transition).toHaveBeenCalledTimes(2);
    });
  });

  describe('getCurrentWorkflowState', () => {
    it('should return ticket status from database', async () => {
      const ticketId = 'test-ticket-id';
      const mockTicket = {
        id: ticketId,
        status: WorkflowState.DOCTOR_CONSULTATION,
      };

      ticketRepository.findOne.mockResolvedValue(mockTicket as any);

      const result = await orchestrator.getCurrentWorkflowState(ticketId);

      expect(result).toBe(WorkflowState.DOCTOR_CONSULTATION);
      expect(ticketRepository.findOne).toHaveBeenCalledWith({
        where: { id: ticketId },
      });
    });

    it('should return null for non-existent ticket', async () => {
      const ticketId = 'non-existent-ticket';

      ticketRepository.findOne.mockResolvedValue(null);

      const result = await orchestrator.getCurrentWorkflowState(ticketId);

      expect(result).toBeNull();
    });

    it('should handle database errors', async () => {
      const ticketId = 'test-ticket-id';

      ticketRepository.findOne.mockRejectedValue(new Error('Database error'));

      const result = await orchestrator.getCurrentWorkflowState(ticketId);

      expect(result).toBeNull();
    });
  });

  describe('retryFailedWorkflow', () => {
    it('should retry failed workflow successfully', async () => {
      const ticketId = 'test-ticket-id';
      const mockTicket = {
        id: ticketId,
        userId: 'test-user-id',
        status: WorkflowState.FAILED,
        category: 'A',
        assignedTo: 'doctor-123',
        createdAt: new Date(),
      };

      ticketRepository.findOne.mockResolvedValue(mockTicket as any);
      // Allow only the first transition (START_REFUND_REQUEST) when retrying
      stateMachine.canTransition
        .mockReturnValueOnce(true)
        .mockReturnValue(false);
      stateMachine.transition.mockResolvedValue({
        ticketId,
        userId: mockTicket.userId,
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        category: 'A' as any,
        assignedTo: 'doctor-123' as any,
        errors: [],
        metadata: { retryAttempt: true },
        communicationAttempts: 0,
        createdAt: mockTicket.createdAt,
        updatedAt: new Date(),
      });

      ticketRepository.update.mockResolvedValue(undefined as any);

      const result = await orchestrator.retryFailedWorkflow(ticketId);

      expect(result.currentState).toBe(WorkflowState.ELIGIBILITY_CHECK);
      expect(result.metadata.retryAttempt).toBe(true);
      expect(stateMachine.transition).toHaveBeenCalledWith(
        WorkflowEvent.START_REFUND_REQUEST,
        expect.objectContaining({
          currentState: WorkflowState.FAILED,
        }),
      );
    });

    it('should throw error for non-existent ticket', async () => {
      const ticketId = 'non-existent-ticket';

      ticketRepository.findOne.mockResolvedValue(null);

      await expect(orchestrator.retryFailedWorkflow(ticketId)).rejects.toThrow(
        'Ticket non-existent-ticket not found',
      );
    });
  });

  describe('getWorkflowHistory', () => {
    it('should return empty array for now', async () => {
      const ticketId = 'test-ticket-id';

      const result = await orchestrator.getWorkflowHistory(ticketId);

      expect(result).toEqual([]);
    });
  });
});

describe('StartWorkflowCommand', () => {
  let command: StartWorkflowCommand;
  let eligibilityService: jest.Mocked<EligibilityService>;

  beforeEach(async () => {
    const mockEligibilityService = {
      checkEligibility: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StartWorkflowCommand,
        { provide: EligibilityService, useValue: mockEligibilityService },
      ],
    }).compile();

    command = module.get<StartWorkflowCommand>(StartWorkflowCommand);
    eligibilityService = module.get(EligibilityService);
  });

  it('should execute eligibility check', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.INITIAL,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockEligibilityResult = {
      eligible: true,
      requiresDoctorConsultation: true,
    };

    eligibilityService.checkEligibility.mockResolvedValue(
      mockEligibilityResult as any,
    );

    const result = await command.execute(mockContext);

    expect(result.metadata.eligibilityResult).toEqual(mockEligibilityResult);
    expect(result.metadata.lastExecutedCommand).toBe('StartWorkflowCommand');
    expect(eligibilityService.checkEligibility).toHaveBeenCalledWith(
      mockContext.userId,
    );
  });

  it('should handle eligibility check errors', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.INITIAL,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    eligibilityService.checkEligibility.mockRejectedValue(
      new Error('Eligibility service error'),
    );

    await expect(command.execute(mockContext)).rejects.toThrow(
      'Eligibility service error',
    );
  });

  it('should validate execution conditions', () => {
    const validContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.INITIAL,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const invalidContext: WorkflowContext = {
      ...validContext,
      currentState: WorkflowState.ELIGIBILITY_CHECK,
    };

    expect(command.canExecute(validContext)).toBe(true);
    expect(command.canExecute(invalidContext)).toBe(false);
  });

  it('should return correct command name', () => {
    expect(command.getCommandName()).toBe('StartWorkflowCommand');
  });
});

describe('CategoryAssignmentCommand', () => {
  let command: CategoryAssignmentCommand;
  let eligibilityService: jest.Mocked<EligibilityService>;

  beforeEach(async () => {
    const mockEligibilityService = {
      checkEligibility: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryAssignmentCommand,
        { provide: EligibilityService, useValue: mockEligibilityService },
      ],
    }).compile();

    command = module.get<CategoryAssignmentCommand>(CategoryAssignmentCommand);
    eligibilityService = module.get(EligibilityService);
  });

  it('should assign Category A for doctor consultation requirement', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.CATEGORY_ASSIGNMENT,
      errors: [],
      metadata: {
        eligibilityResult: {
          requiresDoctorConsultation: true,
        },
      },
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await command.execute(mockContext);

    expect(result.category).toBe('A');
    expect(result.metadata.categoryAssignedAt).toBeDefined();
    expect(result.metadata.lastExecutedCommand).toBe(
      'CategoryAssignmentCommand',
    );
  });

  it('should assign Category B for non-doctor consultation cases', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.CATEGORY_ASSIGNMENT,
      errors: [],
      metadata: {
        eligibilityResult: {
          requiresDoctorConsultation: false,
        },
      },
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await command.execute(mockContext);

    expect(result.category).toBe('B');
  });

  it('should validate execution conditions', () => {
    const validContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.CATEGORY_ASSIGNMENT,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const invalidContext: WorkflowContext = {
      ...validContext,
      currentState: WorkflowState.INITIAL,
    };

    expect(command.canExecute(validContext)).toBe(true);
    expect(command.canExecute(invalidContext)).toBe(false);
  });
});

describe('DoctorAssignmentCommand', () => {
  let command: DoctorAssignmentCommand;
  let doctorService: jest.Mocked<DoctorService>;

  beforeEach(async () => {
    const mockDoctorService = {
      assignTicket: jest.fn(),
      processConsultation: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DoctorAssignmentCommand,
        { provide: DoctorService, useValue: mockDoctorService },
      ],
    }).compile();

    command = module.get<DoctorAssignmentCommand>(DoctorAssignmentCommand);
    doctorService = module.get(DoctorService);
  });

  it('should assign doctor to ticket', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.DOCTOR_ASSIGNMENT,
      category: 'A' as any,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockAssignment = {
      verdict: 'APPROVED',
      consultation: { id: 'consultation-1' },
    };

    (doctorService as any).processConsultation.mockResolvedValue(mockAssignment);

    const result = await command.execute(mockContext);

    expect(result.assignedTo).toBe('DOCTOR');
    expect(result.metadata.doctorAssignment).toEqual(mockAssignment);
    expect(result.metadata.doctorAssignedAt).toBeDefined();
    expect((doctorService as any).processConsultation).toHaveBeenCalledWith(
      mockContext.ticketId,
      { metadata: mockContext.metadata }
    );
  });

  it('should validate execution conditions for Category A only', () => {
    const validContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.DOCTOR_ASSIGNMENT,
      category: 'A' as any,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const invalidContextWrongState: WorkflowContext = {
      ...validContext,
      currentState: WorkflowState.COMPLAINTS_ASSIGNMENT,
    };

    const invalidContextWrongCategory: WorkflowContext = {
      ...validContext,
      category: 'B' as any,
    };

    expect(command.canExecute(validContext)).toBe(true);
    expect(command.canExecute(invalidContextWrongState)).toBe(false);
    expect(command.canExecute(invalidContextWrongCategory)).toBe(false);
  });
});

describe('DoctorConsultationCommand', () => {
  let command: DoctorConsultationCommand;
  let doctorService: jest.Mocked<DoctorService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  beforeEach(async () => {
    const mockDoctorService = {
      scheduleConsultation: jest.fn(),
      processConsultation: jest.fn(),
      simulateConsultation: jest.fn(),
    };

    const mockCommunicationsService = {
      sendWhatsAppMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DoctorConsultationCommand,
        { provide: DoctorService, useValue: mockDoctorService },
        { provide: CommunicationsService, useValue: mockCommunicationsService },
      ],
    }).compile();

    command = module.get<DoctorConsultationCommand>(DoctorConsultationCommand);
    doctorService = module.get(DoctorService);
    communicationsService = module.get(CommunicationsService);
  });

  it('should schedule consultation and send communication', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.DOCTOR_CONSULTATION,
      assignedTo: 'doctor-123' as any,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockConsultation = {
      verdict: 'APPROVED',
      consultation: { id: 'consultation-1' },
    };

    doctorService.processConsultation.mockResolvedValue(mockConsultation);
    communicationsService.sendWhatsAppMessage.mockResolvedValue({
      success: true,
      messageId: 'msg-123',
      timestamp: new Date(),
    });

    const result = await command.execute(mockContext);

    expect(result.metadata.consultation).toEqual(mockConsultation);
    expect(result.metadata.consultationScheduledAt).toBeDefined();
    expect(doctorService.processConsultation).toHaveBeenCalledWith(
      mockContext.ticketId,
      mockContext.assignedTo,
    );
    expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalledWith({
      ticketId: mockContext.ticketId,
      phoneNumber: '+911234567890',
      templateType: 'DOCTOR_CONSULTATION_SCHEDULED',
      templateData: {
        name: 'Customer',
        ticketId: mockContext.ticketId,
        amount: 0,
      },
    });
  });
});

describe('FinanceProcessingCommand', () => {
  let command: FinanceProcessingCommand;
  let financeService: jest.Mocked<FinanceService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  beforeEach(async () => {
    const mockFinanceService = {
      processRefund: jest.fn(),
    };

    const mockCommunicationsService = {
      sendWhatsAppMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinanceProcessingCommand,
        { provide: FinanceService, useValue: mockFinanceService },
        { provide: CommunicationsService, useValue: mockCommunicationsService },
      ],
    }).compile();

    command = module.get<FinanceProcessingCommand>(FinanceProcessingCommand);
    financeService = module.get(FinanceService);
    communicationsService = module.get(CommunicationsService);
  });

  it('should process refund and send communication', async () => {
    const mockContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.FINANCE_PROCESSING,
      category: 'A' as any,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const mockRefundResult = {
      success: true,
      message: 'Refund processed successfully',
      refundCalculation: {
        approvedAmount: 1000,
      },
      estimatedProcessingDays: 5,
    };

    financeService.processRefund.mockResolvedValue(mockRefundResult);
    communicationsService.sendWhatsAppMessage.mockResolvedValue({
      success: true,
      messageId: 'msg-123',
      timestamp: new Date(),
    });

    const result = await command.execute(mockContext);

    expect(result.metadata.refundResult).toEqual(mockRefundResult);
    expect(result.metadata.refundProcessingStartedAt).toBeDefined();
    expect(financeService.processRefund).toHaveBeenCalledWith({
      ticketId: mockContext.ticketId,
      approvedAmount: 1000,
      processingNotes: `Workflow automation - Category ${mockContext.category} approval`
    });
    expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalledWith({
      ticketId: mockContext.ticketId,
      phoneNumber: '+911234567890',
      templateType: 'REFUND_APPROVED',
      templateData: {
        name: 'Customer',
        ticketId: mockContext.ticketId,
        amount: 1000,
        processingTime: '5 business days',
      },
    });
  });

  it('should validate execution conditions', () => {
    const validContext: WorkflowContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.FINANCE_PROCESSING,
      errors: [],
      metadata: {},
      communicationAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const invalidContext: WorkflowContext = {
      ...validContext,
      currentState: WorkflowState.DOCTOR_CONSULTATION,
    };

    expect(command.canExecute(validContext)).toBe(true);
    expect(command.canExecute(invalidContext)).toBe(false);
  });
});

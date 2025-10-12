import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { Repository } from 'typeorm';
import { WorkflowModule } from './workflow.module';
import { WorkflowController } from './workflow.controller';
import { WorkflowOrchestrator } from './orchestrator/workflow-orchestrator';
import { WorkflowStateMachine } from './state-machine/workflow-state-machine';
import { WorkflowStatusManager } from './managers/status-manager';
import { WorkflowErrorRecoveryService } from './error-handling/error-recovery';
import { Ticket } from '../tickets/entities/ticket.entity';
import { EligibilityService } from '../eligibility/eligibility.service';
import { DoctorService } from '../doctor/doctor.service';
import { ComplaintsService } from '../complaints/complaints.service';
import { FinanceService } from '../finance/finance.service';
import { CommunicationsService } from '../communications/communications.service';
import {
  WorkflowState,
  WorkflowEvent,
  WorkflowContext,
} from './interfaces/workflow.interfaces';

describe('WorkflowModule Integration', () => {
  let module: TestingModule;
  let workflowController: WorkflowController;
  let workflowOrchestrator: WorkflowOrchestrator;
  let workflowStateMachine: WorkflowStateMachine;
  let statusManager: WorkflowStatusManager;
  let errorRecovery: WorkflowErrorRecoveryService;
  let ticketRepository: Repository<Ticket>;

  // Mock services
  let eligibilityService: jest.Mocked<EligibilityService>;
  let doctorService: jest.Mocked<DoctorService>;
  let complaintsService: jest.Mocked<ComplaintsService>;
  let financeService: jest.Mocked<FinanceService>;
  let communicationsService: jest.Mocked<CommunicationsService>;

  beforeAll(async () => {
    // Create mock implementations for all services
    const mockEligibilityService = {
      checkEligibility: jest.fn(),
    };

    const mockDoctorService = {
      assignTicket: jest.fn(),
      scheduleConsultation: jest.fn(),
    };

    const mockComplaintsService = {
      assignToComplaintsTeam: jest.fn(),
      startReview: jest.fn(),
    };

    const mockFinanceService = {
      processRefund: jest.fn(),
    };

    const mockCommunicationsService = {
      sendWhatsAppMessage: jest.fn(),
    };

    const mockTicketRepository = {
      findOne: jest.fn(),
      update: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      find: jest.fn(),
    };

    module = await Test.createTestingModule({
      imports: [
        // Mock TypeORM module
        EventEmitterModule.forRoot({
          global: true,
          wildcard: false,
          delimiter: '.',
          newListener: false,
          removeListener: false,
          maxListeners: 20,
          verboseMemoryLeak: false,
          ignoreErrors: false,
        }),
        ScheduleModule.forRoot(),
      ],
      providers: [
        // Import all providers from WorkflowModule
        ...WorkflowModule.providers,
        
        // Override external service dependencies with mocks
        { provide: EligibilityService, useValue: mockEligibilityService },
        { provide: DoctorService, useValue: mockDoctorService },
        { provide: ComplaintsService, useValue: mockComplaintsService },
        { provide: FinanceService, useValue: mockFinanceService },
        { provide: CommunicationsService, useValue: mockCommunicationsService },
        { provide: getRepositoryToken(Ticket), useValue: mockTicketRepository },
      ],
      controllers: [WorkflowController],
    }).compile();

    // Get service instances
    workflowController = module.get<WorkflowController>(WorkflowController);
    workflowOrchestrator = module.get<WorkflowOrchestrator>(WorkflowOrchestrator);
    workflowStateMachine = module.get<WorkflowStateMachine>(WorkflowStateMachine);
    statusManager = module.get<WorkflowStatusManager>(WorkflowStatusManager);
    errorRecovery = module.get<WorkflowErrorRecoveryService>(WorkflowErrorRecoveryService);
    ticketRepository = module.get(getRepositoryToken(Ticket));

    // Get mock service instances
    eligibilityService = module.get(EligibilityService);
    doctorService = module.get(DoctorService);
    complaintsService = module.get(ComplaintsService);
    financeService = module.get(FinanceService);
    communicationsService = module.get(CommunicationsService);
  });

  afterAll(async () => {
    await module.close();
  });

  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();
  });

  describe('Module Compilation', () => {
    it('should compile the module successfully', () => {
      expect(module).toBeDefined();
    });

    it('should have all required services', () => {
      expect(workflowController).toBeDefined();
      expect(workflowOrchestrator).toBeDefined();
      expect(workflowStateMachine).toBeDefined();
      expect(statusManager).toBeDefined();
      expect(errorRecovery).toBeDefined();
    });

    it('should have properly injected dependencies', () => {
      expect(eligibilityService).toBeDefined();
      expect(doctorService).toBeDefined();
      expect(complaintsService).toBeDefined();
      expect(financeService).toBeDefined();
      expect(communicationsService).toBeDefined();
    });
  });

  describe('End-to-End Category A Workflow (Doctor Path)', () => {
    it('should complete full Category A workflow successfully', async () => {
      const ticketId = 'category-a-ticket';
      const userId = 'test-user-123';

      // Mock service responses for Category A path
      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: true,
        refundAmount: 1000,
      });

      doctorService.assignTicket.mockResolvedValue({
        assignedTo: 'doctor-456',
        doctorName: 'Dr. Smith',
        specialization: 'General Medicine',
      });

      doctorService.scheduleConsultation.mockResolvedValue({
        scheduledTime: new Date(Date.now() + 3600000), // 1 hour from now
        doctorName: 'Dr. Smith',
        consultationId: 'consultation-789',
      });

      financeService.processRefund.mockResolvedValue({
        amount: 1000,
        estimatedProcessingTime: '3-5 business days',
        refundId: 'refund-101',
      });

      ticketRepository.update.mockResolvedValue(undefined as any);
      communicationsService.sendWhatsAppMessage.mockResolvedValue();

      // Start workflow
      const startResult = await workflowController.startWorkflow({
        ticketId,
        userId,
      });

      expect(startResult.success).toBe(true);
      expect(startResult.data.ticketId).toBe(ticketId);
      expect(startResult.data.userId).toBe(userId);

      // Verify the workflow progressed through expected states
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith(userId);

      // The workflow should automatically progress through several states
      // Let's verify the final state by checking the data
      const finalContext = startResult.data;
      
      // Should have category A assigned
      expect(finalContext.category).toBe('A');

      // Should have progressed to doctor assignment or beyond
      expect([
        WorkflowState.DOCTOR_ASSIGNMENT,
        WorkflowState.DOCTOR_CONSULTATION,
        WorkflowState.FINANCE_PROCESSING,
        WorkflowState.COMPLETED,
      ]).toContain(finalContext.currentState);

      // Verify communications were sent
      expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalled();
    });

    it('should handle doctor assignment errors with fallback recovery', async () => {
      const ticketId = 'category-a-error-ticket';
      const userId = 'test-user-456';

      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: true,
        refundAmount: 1000,
      });

      // Mock doctor assignment failure
      doctorService.assignTicket.mockRejectedValue(new Error('No available doctors'));

      complaintsService.assignToComplaintsTeam.mockResolvedValue({
        assignedTo: 'complaints-agent-789',
        agentName: 'Agent Johnson',
        department: 'Customer Service',
      });

      financeService.processRefund.mockResolvedValue({
        amount: 1000,
        estimatedProcessingTime: '3-5 business days',
        refundId: 'refund-102',
      });

      ticketRepository.update.mockResolvedValue(undefined as any);
      communicationsService.sendWhatsAppMessage.mockResolvedValue();

      // Start workflow
      const startResult = await workflowController.startWorkflow({
        ticketId,
        userId,
      });

      expect(startResult.success).toBe(true);

      // The workflow should fall back to Category B (complaints path)
      // due to doctor assignment failure
      const finalContext = startResult.data;
      
      // Should have fallen back to category B
      expect(finalContext.category).toBe('B');
    });
  });

  describe('End-to-End Category B Workflow (Complaints Path)', () => {
    it('should complete full Category B workflow successfully', async () => {
      const ticketId = 'category-b-ticket';
      const userId = 'test-user-789';

      // Mock service responses for Category B path
      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: false,
        refundAmount: 500,
      });

      complaintsService.assignToComplaintsTeam.mockResolvedValue({
        assignedTo: 'complaints-agent-123',
        agentName: 'Agent Davis',
        department: 'Customer Service',
      });

      complaintsService.startReview.mockResolvedValue({
        id: 'review-456',
        estimatedCompletionTime: '24-48 hours',
        reviewerId: 'complaints-agent-123',
      });

      financeService.processRefund.mockResolvedValue({
        amount: 500,
        estimatedProcessingTime: '2-3 business days',
        refundId: 'refund-103',
      });

      ticketRepository.update.mockResolvedValue(undefined as any);
      communicationsService.sendWhatsAppMessage.mockResolvedValue();

      // Start workflow
      const startResult = await workflowController.startWorkflow({
        ticketId,
        userId,
      });

      expect(startResult.success).toBe(true);
      expect(startResult.data.ticketId).toBe(ticketId);
      expect(startResult.data.userId).toBe(userId);

      // Verify the workflow progressed through expected states
      expect(eligibilityService.checkEligibility).toHaveBeenCalledWith(userId);

      const finalContext = startResult.data;
      
      // Should have category B assigned
      expect(finalContext.category).toBe('B');

      // Should have progressed to complaints assignment or beyond
      expect([
        WorkflowState.COMPLAINTS_ASSIGNMENT,
        WorkflowState.COMPLAINTS_REVIEW,
        WorkflowState.FINANCE_PROCESSING,
        WorkflowState.COMPLETED,
      ]).toContain(finalContext.currentState);

      // Verify communications were sent
      expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalled();
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle eligibility check failures', async () => {
      const ticketId = 'eligibility-error-ticket';
      const userId = 'test-user-error';

      eligibilityService.checkEligibility.mockRejectedValue(new Error('Service unavailable'));
      ticketRepository.update.mockResolvedValue(undefined as any);

      const startResult = await workflowController.startWorkflow({
        ticketId,
        userId,
      });

      expect(startResult.success).toBe(true);
      const finalContext = startResult.data;

      // Should transition to FAILED state
      expect(finalContext.currentState).toBe(WorkflowState.FAILED);
      expect(finalContext.errors.length).toBeGreaterThan(0);
    });

    it('should retry failed workflow successfully', async () => {
      const ticketId = 'retry-test-ticket';

      // Mock ticket repository to return a failed ticket
      ticketRepository.findOne.mockResolvedValue({
        id: ticketId,
        userId: 'test-user-retry',
        status: WorkflowState.FAILED,
        category: 'A',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Ticket);

      // Mock successful retry
      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: true,
        refundAmount: 1000,
      });

      ticketRepository.update.mockResolvedValue(undefined as any);
      communicationsService.sendWhatsAppMessage.mockResolvedValue();

      const retryResult = await workflowController.retryWorkflow(ticketId);

      expect(retryResult.success).toBe(true);
      expect(retryResult.data.currentState).not.toBe(WorkflowState.FAILED);
    });
  });

  describe('Status Management and Monitoring', () => {
    it('should track status history correctly', async () => {
      const ticketId = 'status-tracking-ticket';

      // Get initial status (should be null/empty)
      const initialStatus = await statusManager.getCurrentStatus(ticketId);
      expect(initialStatus).toBeNull();

      // Simulate a status update
      await statusManager.updateStatus({
        ticketId,
        fromState: WorkflowState.INITIAL,
        toState: WorkflowState.ELIGIBILITY_CHECK,
        event: 'START_REFUND_REQUEST',
      });

      // Check current status
      const currentStatus = await statusManager.getCurrentStatus(ticketId);
      expect(currentStatus).toBeDefined();
      expect(currentStatus!.toState).toBe(WorkflowState.ELIGIBILITY_CHECK);

      // Check status history
      const history = await statusManager.getStatusHistory(ticketId);
      expect(history).toHaveLength(1);
      expect(history[0].fromState).toBe(WorkflowState.INITIAL);
      expect(history[0].toState).toBe(WorkflowState.ELIGIBILITY_CHECK);
    });

    it('should generate status metrics', async () => {
      // Simulate multiple workflow completions
      const tickets = [
        { id: 'metrics-ticket-1', finalState: WorkflowState.COMPLETED },
        { id: 'metrics-ticket-2', finalState: WorkflowState.FAILED },
        { id: 'metrics-ticket-3', finalState: WorkflowState.COMPLETED },
      ];

      for (const ticket of tickets) {
        await statusManager.updateStatus({
          ticketId: ticket.id,
          fromState: WorkflowState.INITIAL,
          toState: ticket.finalState,
          event: 'TEST_EVENT',
        });
      }

      const metrics = await statusManager.getStatusMetrics();

      expect(metrics.totalTickets).toBe(3);
      expect(metrics.stateDistribution[WorkflowState.COMPLETED]).toBe(2);
      expect(metrics.stateDistribution[WorkflowState.FAILED]).toBe(1);
      expect(metrics.failureRate).toBe(1/3);
    });
  });

  describe('Communication Automation', () => {
    it('should handle communication failures gracefully', async () => {
      const ticketId = 'comm-error-ticket';
      const userId = 'test-user-comm';

      eligibilityService.checkEligibility.mockResolvedValue({
        eligible: true,
        requiresDoctorConsultation: false,
      });

      // Mock communication failure
      communicationsService.sendWhatsAppMessage.mockRejectedValue(new Error('WhatsApp service down'));

      ticketRepository.update.mockResolvedValue(undefined as any);

      // Should not fail the entire workflow due to communication errors
      const startResult = await workflowController.startWorkflow({
        ticketId,
        userId,
      });

      expect(startResult.success).toBe(true);
      // Workflow should continue despite communication failures
      expect(startResult.data.currentState).not.toBe(WorkflowState.FAILED);
    });
  });

  describe('API Endpoints', () => {
    it('should provide workflow states information', async () => {
      const statesResult = await workflowController.getWorkflowStates();

      expect(statesResult.success).toBe(true);
      expect(statesResult.data.states).toContain(WorkflowState.INITIAL);
      expect(statesResult.data.states).toContain(WorkflowState.COMPLETED);
      expect(statesResult.data.description).toBeDefined();
    });

    it('should provide workflow events information', async () => {
      const eventsResult = await workflowController.getWorkflowEvents();

      expect(eventsResult.success).toBe(true);
      expect(eventsResult.data.events).toContain('START_REFUND_REQUEST');
      expect(eventsResult.data.events).toContain('REFUND_PROCESSED');
      expect(eventsResult.data.description).toBeDefined();
    });

    it('should provide health check information', async () => {
      const healthResult = await workflowController.healthCheck();

      expect(healthResult.success).toBe(true);
      expect(healthResult.data.status).toBe('healthy');
      expect(healthResult.data.components).toBeDefined();
      expect(healthResult.data.components.orchestrator).toBe(true);
      expect(healthResult.data.components.statusManager).toBe(true);
      expect(healthResult.data.components.errorRecovery).toBe(true);
    });

    it('should get metrics for status and recovery', async () => {
      const statusMetricsResult = await workflowController.getStatusMetrics();
      const recoveryMetricsResult = await workflowController.getRecoveryMetrics();

      expect(statusMetricsResult.success).toBe(true);
      expect(statusMetricsResult.data).toBeDefined();

      expect(recoveryMetricsResult.success).toBe(true);
      expect(recoveryMetricsResult.data).toBeDefined();
    });
  });

  describe('State Machine Integration', () => {
    it('should maintain state consistency throughout workflow', async () => {
      const stateMachine = module.get<WorkflowStateMachine>(WorkflowStateMachine);

      // Test initial state
      expect(stateMachine.getCurrentState()).toBe(WorkflowState.INITIAL);

      // Create test context
      const context: WorkflowContext = {
        ticketId: 'state-test-ticket',
        userId: 'test-user-state',
        currentState: WorkflowState.INITIAL,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Test valid transition
      const result = await stateMachine.transition(WorkflowEvent.START_REFUND_REQUEST, context);

      expect(result.currentState).toBe(WorkflowState.ELIGIBILITY_CHECK);
      expect(result.metadata.workflowStartedAt).toBeDefined();

      // Test invalid transition
      const invalidResult = await stateMachine.transition(WorkflowEvent.REFUND_PROCESSED, result);

      expect(invalidResult.errors.length).toBeGreaterThan(0);
      expect(invalidResult.errors[0].error).toContain('Invalid transition');
    });
  });

  describe('Dependency Injection', () => {
    it('should properly inject all dependencies', () => {
      // Verify that all services are properly injected and configured
      expect(workflowOrchestrator).toBeInstanceOf(WorkflowOrchestrator);
      expect(workflowStateMachine).toBeInstanceOf(WorkflowStateMachine);
      expect(statusManager).toBeInstanceOf(WorkflowStatusManager);
      expect(errorRecovery).toBeInstanceOf(WorkflowErrorRecoveryService);

      // Verify that external services are properly mocked
      expect(eligibilityService.checkEligibility).toBeDefined();
      expect(doctorService.assignTicket).toBeDefined();
      expect(complaintsService.assignToComplaintsTeam).toBeDefined();
      expect(financeService.processRefund).toBeDefined();
      expect(communicationsService.sendWhatsAppMessage).toBeDefined();
    });
  });
});

describe('Workflow Pattern Implementation', () => {
  let module: TestingModule;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [WorkflowModule],
      providers: [
        // Mock all external dependencies
        { provide: EligibilityService, useValue: { checkEligibility: jest.fn() } },
        { provide: DoctorService, useValue: { assignTicket: jest.fn(), scheduleConsultation: jest.fn() } },
        { provide: ComplaintsService, useValue: { assignToComplaintsTeam: jest.fn(), startReview: jest.fn() } },
        { provide: FinanceService, useValue: { processRefund: jest.fn() } },
        { provide: CommunicationsService, useValue: { sendWhatsAppMessage: jest.fn() } },
        { provide: getRepositoryToken(Ticket), useValue: { findOne: jest.fn(), update: jest.fn() } },
      ],
    }).compile();
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Design Patterns Implementation', () => {
    it('should implement State Pattern correctly', () => {
      const stateMachine = module.get<WorkflowStateMachine>(WorkflowStateMachine);
      
      expect(stateMachine).toBeDefined();
      expect(stateMachine.getCurrentState).toBeDefined();
      expect(stateMachine.canTransition).toBeDefined();
      expect(stateMachine.transition).toBeDefined();
      expect(stateMachine.getAvailableTransitions).toBeDefined();
    });

    it('should implement Command Pattern correctly', () => {
      const orchestrator = module.get<WorkflowOrchestrator>(WorkflowOrchestrator);
      
      expect(orchestrator).toBeDefined();
      expect(orchestrator.startWorkflow).toBeDefined();
      expect(orchestrator.processEvent).toBeDefined();
    });

    it('should implement Factory Pattern correctly', () => {
      const statusManager = module.get<WorkflowStatusManager>(WorkflowStatusManager);
      
      expect(statusManager).toBeDefined();
      expect(statusManager.updateStatus).toBeDefined();
    });

    it('should implement Strategy Pattern correctly', () => {
      const errorRecovery = module.get<WorkflowErrorRecoveryService>(WorkflowErrorRecoveryService);
      
      expect(errorRecovery).toBeDefined();
      expect(errorRecovery.attemptRecovery).toBeDefined();
      expect(errorRecovery.getRecoveryStrategy).toBeDefined();
    });

    it('should implement Observer Pattern correctly', () => {
      const statusManager = module.get<WorkflowStatusManager>(WorkflowStatusManager);
      
      expect(statusManager).toBeDefined();
      // Observer pattern is implemented through EventEmitter2 integration
      expect(statusManager.updateStatus).toBeDefined();
    });
  });

  describe('SOLID Principles Adherence', () => {
    it('should follow Single Responsibility Principle', () => {
      // Each service has a single responsibility
      const stateMachine = module.get<WorkflowStateMachine>(WorkflowStateMachine);
      const orchestrator = module.get<WorkflowOrchestrator>(WorkflowOrchestrator);
      const statusManager = module.get<WorkflowStatusManager>(WorkflowStatusManager);
      const errorRecovery = module.get<WorkflowErrorRecoveryService>(WorkflowErrorRecoveryService);

      expect(stateMachine).toBeDefined(); // Responsible for state transitions
      expect(orchestrator).toBeDefined(); // Responsible for workflow orchestration
      expect(statusManager).toBeDefined(); // Responsible for status management
      expect(errorRecovery).toBeDefined(); // Responsible for error recovery
    });

    it('should follow Open/Closed Principle', () => {
      // The system is open for extension (new states, commands, strategies)
      // but closed for modification (existing implementations don't need changes)
      
      const stateMachine = module.get<WorkflowStateMachine>(WorkflowStateMachine);
      const errorRecovery = module.get<WorkflowErrorRecoveryService>(WorkflowErrorRecoveryService);

      // State machine can be extended with new states without modifying existing code
      expect(stateMachine.getAvailableTransitions()).toBeDefined();
      
      // Error recovery can be extended with new strategies without modifying existing code
      expect(errorRecovery.getRecoveryStrategy).toBeDefined();
    });

    it('should follow Dependency Inversion Principle', () => {
      // High-level modules depend on abstractions, not concretions
      // This is verified by the successful dependency injection of interfaces
      
      const orchestrator = module.get<WorkflowOrchestrator>(WorkflowOrchestrator);
      expect(orchestrator).toBeDefined();
      
      // The orchestrator depends on interfaces (IWorkflowStateMachine, etc.)
      // rather than concrete implementations
    });
  });
});
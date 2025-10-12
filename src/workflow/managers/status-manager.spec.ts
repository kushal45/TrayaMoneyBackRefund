import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WorkflowStatusManager,
  StatusUpdateFactory,
  CommunicationTemplateFactory,
  CommunicationAutomationService,
} from './status-manager';
import { CommunicationsService } from '../../communications/communications.service';
import {
  WorkflowState,
  WorkflowContext,
  CommunicationTrigger,
} from '../interfaces/workflow.interfaces';

describe('StatusUpdateFactory', () => {
  let factory: StatusUpdateFactory;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [StatusUpdateFactory],
    }).compile();

    factory = module.get<StatusUpdateFactory>(StatusUpdateFactory);
  });

  describe('createStatusUpdate', () => {
    it('should create status update with correct properties', () => {
      const ticketId = 'test-ticket-id';
      const fromState = WorkflowState.INITIAL;
      const toState = WorkflowState.ELIGIBILITY_CHECK;
      const metadata = { testData: 'value' };

      const result = factory.createStatusUpdate(
        ticketId,
        fromState,
        toState,
        metadata,
      );

      expect(result).toEqual({
        ticketId,
        fromState,
        toState,
        timestamp: expect.any(Date),
        metadata,
        priority: 'medium',
        notificationRequired: false,
      });
    });

    it('should assign correct priorities for different states', () => {
      const testCases = [
        { state: WorkflowState.INITIAL, expectedPriority: 'low' },
        { state: WorkflowState.ELIGIBILITY_CHECK, expectedPriority: 'medium' },
        { state: WorkflowState.DOCTOR_ASSIGNMENT, expectedPriority: 'high' },
        {
          state: WorkflowState.FINANCE_PROCESSING,
          expectedPriority: 'critical',
        },
        { state: WorkflowState.COMPLETED, expectedPriority: 'critical' },
        { state: WorkflowState.FAILED, expectedPriority: 'critical' },
        { state: WorkflowState.ESCALATED, expectedPriority: 'critical' },
      ];

      testCases.forEach(({ state, expectedPriority }) => {
        const result = factory.createStatusUpdate(
          'test-id',
          WorkflowState.INITIAL,
          state,
        );
        expect(result.priority).toBe(expectedPriority);
      });
    });

    it('should determine notification requirements correctly', () => {
      const notificationStates = [
        WorkflowState.DOCTOR_CONSULTATION,
        WorkflowState.COMPLAINTS_REVIEW,
        WorkflowState.FINANCE_PROCESSING,
        WorkflowState.COMPLETED,
        WorkflowState.FAILED,
        WorkflowState.ESCALATED,
      ];

      const nonNotificationStates = [
        WorkflowState.INITIAL,
        WorkflowState.ELIGIBILITY_CHECK,
        WorkflowState.CATEGORY_ASSIGNMENT,
      ];

      notificationStates.forEach((state) => {
        const result = factory.createStatusUpdate(
          'test-id',
          WorkflowState.INITIAL,
          state,
        );
        expect(result.notificationRequired).toBe(true);
      });

      nonNotificationStates.forEach((state) => {
        const result = factory.createStatusUpdate(
          'test-id',
          WorkflowState.INITIAL,
          state,
        );
        expect(result.notificationRequired).toBe(false);
      });
    });

    it('should use empty metadata when not provided', () => {
      const result = factory.createStatusUpdate(
        'test-id',
        WorkflowState.INITIAL,
        WorkflowState.ELIGIBILITY_CHECK,
      );
      expect(result.metadata).toEqual({});
    });
  });
});

describe('CommunicationTemplateFactory', () => {
  let factory: CommunicationTemplateFactory;
  let mockContext: WorkflowContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CommunicationTemplateFactory],
    }).compile();

    factory = module.get<CommunicationTemplateFactory>(
      CommunicationTemplateFactory,
    );

    mockContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.DOCTOR_CONSULTATION,
      errors: [],
      metadata: {
        doctorAssignment: { doctorName: 'Dr. Smith' },
        consultation: { scheduledTime: new Date() },
        refundResult: { amount: 1000 },
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });

  describe('getTemplate', () => {
    it('should return workflow started template', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.WORKFLOW_STARTED,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'WORKFLOW_STARTED',
        type: 'whatsapp',
        content:
          'Your refund request has been received and is being processed.',
        variables: {
          ticketId: mockContext.ticketId,
          expectedTime: '24-48 hours',
        },
      });
    });

    it('should return doctor assigned template with doctor name', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.DOCTOR_ASSIGNED,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'DOCTOR_ASSIGNED',
        type: 'whatsapp',
        content: 'A doctor has been assigned to review your case.',
        variables: {
          ticketId: mockContext.ticketId,
          doctorName: 'Dr. Smith',
        },
      });
    });

    it('should use fallback doctor name when not available', () => {
      const contextWithoutDoctor = {
        ...mockContext,
        metadata: {},
      };

      const template = factory.getTemplate(
        CommunicationTrigger.DOCTOR_ASSIGNED,
        contextWithoutDoctor,
      );

      expect(template.variables.doctorName).toBe('Our medical team');
    });

    it('should return consultation scheduled template', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.CONSULTATION_SCHEDULED,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'CONSULTATION_SCHEDULED',
        type: 'whatsapp',
        content:
          'Your consultation has been scheduled. You will receive a call shortly.',
        variables: {
          ticketId: mockContext.ticketId,
          scheduledTime: mockContext.metadata.consultation.scheduledTime,
        },
      });
    });

    it('should return call reminder template', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.CALL_REMINDER,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'CALL_REMINDER',
        type: 'whatsapp',
        content: 'Reminder: Your consultation call is scheduled in 30 minutes.',
        variables: {
          ticketId: mockContext.ticketId,
          time: '30 minutes',
        },
      });
    });

    it('should return refund processing template', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.REFUND_PROCESSING,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'REFUND_PROCESSING',
        type: 'whatsapp',
        content:
          'Your refund is being processed. You will receive the amount within 3-5 business days.',
        variables: {
          ticketId: mockContext.ticketId,
          amount: 1000,
          timeframe: '3-5 business days',
        },
      });
    });

    it('should return workflow failed template', () => {
      const template = factory.getTemplate(
        CommunicationTrigger.WORKFLOW_FAILED,
        mockContext,
      );

      expect(template).toEqual({
        templateId: 'WORKFLOW_FAILED',
        type: 'whatsapp',
        content:
          'There was an issue processing your refund request. Our team will contact you shortly.',
        variables: {
          ticketId: mockContext.ticketId,
          supportContact: 'customer support',
        },
      });
    });
  });
});

describe('CommunicationAutomationService', () => {
  let service: CommunicationAutomationService;
  let communicationsService: jest.Mocked<CommunicationsService>;
  let templateFactory: jest.Mocked<CommunicationTemplateFactory>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let mockContext: WorkflowContext;

  beforeEach(async () => {
    const mockCommunicationsService = {
      sendWhatsAppMessage: jest.fn(),
    };

    const mockTemplateFactory = {
      getTemplate: jest.fn(),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunicationAutomationService,
        { provide: CommunicationsService, useValue: mockCommunicationsService },
        {
          provide: CommunicationTemplateFactory,
          useValue: mockTemplateFactory,
        },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<CommunicationAutomationService>(
      CommunicationAutomationService,
    );
    communicationsService = module.get(CommunicationsService);
    templateFactory = module.get(CommunicationTemplateFactory);
    eventEmitter = module.get(EventEmitter2);

    mockContext = {
      ticketId: 'test-ticket-id',
      userId: 'test-user-id',
      currentState: WorkflowState.DOCTOR_CONSULTATION,
      errors: [],
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });

  describe('sendCommunication', () => {
    it('should send communication successfully', async () => {
      const mockTemplate = {
        templateId: 'TEST_TEMPLATE',
        type: 'whatsapp' as const,
        content: 'Test message',
        variables: { ticketId: mockContext.ticketId },
      };

      templateFactory.getTemplate.mockReturnValue(mockTemplate);
      communicationsService.sendWhatsAppMessage.mockResolvedValue();

      await service.sendCommunication(
        CommunicationTrigger.WORKFLOW_STARTED,
        mockContext,
      );

      expect(templateFactory.getTemplate).toHaveBeenCalledWith(
        CommunicationTrigger.WORKFLOW_STARTED,
        mockContext,
      );
      expect(communicationsService.sendWhatsAppMessage).toHaveBeenCalledWith({
        ticketId: mockContext.ticketId,
        phoneNumber: '+911234567890',
        templateType: 'REFUND_REQUEST_RECEIVED' as any,
        templateData: {
          name: 'Customer',
          ticketId: mockContext.ticketId,
          amount: 0,
        },
    });
      expect(eventEmitter.emit).toHaveBeenCalledWith('communication.sent', {
        ticketId: mockContext.ticketId,
        trigger: CommunicationTrigger.WORKFLOW_STARTED,
        template: mockTemplate.templateId,
      });
    });

    it('should handle communication errors', async () => {
      const mockTemplate = {
        templateId: 'TEST_TEMPLATE',
        type: 'whatsapp' as const,
        content: 'Test message',
        variables: { ticketId: mockContext.ticketId },
      };

      templateFactory.getTemplate.mockReturnValue(mockTemplate);
      communicationsService.sendWhatsAppMessage.mockRejectedValue(
        new Error('Communication failed'),
      );

      await service.sendCommunication(
        CommunicationTrigger.WORKFLOW_STARTED,
        mockContext,
      );

      expect(eventEmitter.emit).toHaveBeenCalledWith('communication.failed', {
        ticketId: mockContext.ticketId,
        trigger: CommunicationTrigger.WORKFLOW_STARTED,
        error: 'Communication failed',
      });
    });
  });

  describe('event handlers', () => {
    it('should handle workflow started event', async () => {
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();

      await service.handleWorkflowStarted(mockContext);

      expect(service.sendCommunication).toHaveBeenCalledWith(
        CommunicationTrigger.WORKFLOW_STARTED,
        mockContext,
      );
    });

    it('should handle doctor assigned event', async () => {
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();

      await service.handleDoctorAssigned({ context: mockContext });

      expect(service.sendCommunication).toHaveBeenCalledWith(
        CommunicationTrigger.DOCTOR_ASSIGNED,
        mockContext,
      );
    });

    it('should handle state change events with different actions', async () => {
      jest.spyOn(service, 'scheduleConsultationReminder').mockResolvedValue();
      jest.spyOn(service, 'cleanupReminders').mockResolvedValue();

      // Test DOCTOR_CONSULTATION state
      await service.handleStateChange({
        ticketId: 'test-id',
        fromState: WorkflowState.DOCTOR_ASSIGNMENT,
        toState: WorkflowState.DOCTOR_CONSULTATION,
        event: 'DOCTOR_ASSIGNED',
      });

      expect(service.scheduleConsultationReminder).toHaveBeenCalledWith(
        'test-id',
      );

      // Test COMPLETED state
      await service.handleStateChange({
        ticketId: 'test-id',
        fromState: WorkflowState.FINANCE_PROCESSING,
        toState: WorkflowState.COMPLETED,
        event: 'REFUND_PROCESSED',
      });

      expect(service.cleanupReminders).toHaveBeenCalledWith('test-id');
    });

    it('should handle workflow error event', async () => {
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();

      await service.handleWorkflowError({
        context: mockContext,
        error: 'Test error',
      });

      expect(service.sendCommunication).toHaveBeenCalledWith(
        CommunicationTrigger.WORKFLOW_FAILED,
        mockContext,
      );
    });
  });

  describe('reminder management', () => {
    it('should schedule reminder', async () => {
      jest.useFakeTimers();
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();

      await service.scheduleReminder(
        'test-ticket-id',
        CommunicationTrigger.CALL_REMINDER,
        1, // 1 minute
        mockContext,
      );

      // Fast-forward time
      jest.advanceTimersByTime(60 * 1000); // 1 minute

      expect(service.sendCommunication).toHaveBeenCalledWith(
        CommunicationTrigger.CALL_REMINDER,
        mockContext,
      );

      jest.useRealTimers();
    });

    it('should cancel existing reminder when scheduling new one', async () => {
      jest.useFakeTimers();
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();
      const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');

      // Schedule first reminder
      await service.scheduleReminder(
        'test-ticket-id',
        CommunicationTrigger.CALL_REMINDER,
        2,
        mockContext,
      );

      // Schedule second reminder (should cancel first)
      await service.scheduleReminder(
        'test-ticket-id',
        CommunicationTrigger.CALL_ATTEMPT,
        1,
        mockContext,
      );

      expect(clearTimeoutSpy).toHaveBeenCalled();

      jest.useRealTimers();
    });

    it('should cancel reminder successfully', async () => {
      jest.useFakeTimers();
      const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');

      await service.scheduleReminder(
        'test-ticket-id',
        CommunicationTrigger.CALL_REMINDER,
        1,
        mockContext,
      );

      await service.cancelReminder('test-ticket-id');

      expect(clearTimeoutSpy).toHaveBeenCalled();

      jest.useRealTimers();
    });
  });

  describe('handleCallAttempts cron job', () => {
    it('should process call attempts within limit', async () => {
      jest.spyOn(service, 'sendCommunication').mockResolvedValue();

      // Simulate call attempts Map by setting internal state
      (service as any).callAttempts.set('test-ticket-id', 1);

      await service.handleCallAttempts();

      expect(service.sendCommunication).toHaveBeenCalledWith(
        CommunicationTrigger.CALL_ATTEMPT,
        expect.objectContaining({
          ticketId: 'test-ticket-id',
          metadata: { callAttempt: 2 },
        }),
      );

      expect((service as any).callAttempts.get('test-ticket-id')).toBe(2);
    });

    it('should escalate when max attempts reached', async () => {
      // Set call attempts to 3 (max)
      (service as any).callAttempts.set('test-ticket-id', 3);

      await service.handleCallAttempts();

      expect(eventEmitter.emit).toHaveBeenCalledWith('call.attempts.exceeded', {
        ticketId: 'test-ticket-id',
      });

      expect((service as any).callAttempts.has('test-ticket-id')).toBe(false);
    });

    it('should handle communication errors during call attempts', async () => {
      jest
        .spyOn(service, 'sendCommunication')
        .mockRejectedValue(new Error('Communication failed'));

      (service as any).callAttempts.set('test-ticket-id', 1);

      await service.handleCallAttempts();

      // Should still increment attempts despite error
      expect((service as any).callAttempts.get('test-ticket-id')).toBe(1);
    });
  });
});

describe('WorkflowStatusManager', () => {
  let manager: WorkflowStatusManager;
  let statusUpdateFactory: jest.Mocked<StatusUpdateFactory>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    const mockStatusUpdateFactory = {
      createStatusUpdate: jest.fn(),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowStatusManager,
        { provide: StatusUpdateFactory, useValue: mockStatusUpdateFactory },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    manager = module.get<WorkflowStatusManager>(WorkflowStatusManager);
    statusUpdateFactory = module.get(StatusUpdateFactory);
    eventEmitter = module.get(EventEmitter2);
  });

  describe('updateStatus', () => {
    it('should update status and emit events', async () => {
      const mockStatusUpdate = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.INITIAL,
        toState: WorkflowState.ELIGIBILITY_CHECK,
        timestamp: new Date(),
        metadata: {},
        priority: 'medium' as const,
        notificationRequired: false,
      };

      statusUpdateFactory.createStatusUpdate.mockReturnValue(mockStatusUpdate);
      jest
        .spyOn(manager, 'sendRealTimeNotification' as any)
        .mockResolvedValue();

      const event = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.INITIAL,
        toState: WorkflowState.ELIGIBILITY_CHECK,
        event: 'START_REFUND_REQUEST',
      };

      await manager.updateStatus(event);

      expect(statusUpdateFactory.createStatusUpdate).toHaveBeenCalledWith(
        'test-ticket-id',
        WorkflowState.INITIAL,
        WorkflowState.ELIGIBILITY_CHECK,
        { transitionEvent: 'START_REFUND_REQUEST' },
      );

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'status.updated',
        mockStatusUpdate,
      );
    });

    it('should send real-time notification when required', async () => {
      const mockStatusUpdate = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.FINANCE_PROCESSING,
        toState: WorkflowState.COMPLETED,
        timestamp: new Date(),
        metadata: {},
        priority: 'critical' as const,
        notificationRequired: true,
      };

      statusUpdateFactory.createStatusUpdate.mockReturnValue(mockStatusUpdate);
      const sendRealTimeNotificationSpy = jest
        .spyOn(manager, 'sendRealTimeNotification' as any)
        .mockResolvedValue();

      const event = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.FINANCE_PROCESSING,
        toState: WorkflowState.COMPLETED,
        event: 'REFUND_PROCESSED',
      };

      await manager.updateStatus(event);

      expect(sendRealTimeNotificationSpy).toHaveBeenCalledWith(
        mockStatusUpdate,
      );
    });

    it('should handle errors gracefully', async () => {
      statusUpdateFactory.createStatusUpdate.mockImplementation(() => {
        throw new Error('Factory error');
      });

      const event = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.INITIAL,
        toState: WorkflowState.ELIGIBILITY_CHECK,
        event: 'START_REFUND_REQUEST',
      };

      // Should not throw
      await expect(manager.updateStatus(event)).resolves.toBeUndefined();
    });
  });

  describe('getStatusHistory', () => {
    it('should return status history for ticket', async () => {
      const mockStatusUpdate = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.INITIAL,
        toState: WorkflowState.ELIGIBILITY_CHECK,
        timestamp: new Date(),
        metadata: {},
        priority: 'medium' as const,
        notificationRequired: false,
      };

      // Simulate having status history
      (manager as any).statusHistory.set('test-ticket-id', [mockStatusUpdate]);

      const result = await manager.getStatusHistory('test-ticket-id');

      expect(result).toEqual([mockStatusUpdate]);
    });

    it('should return empty array for ticket with no history', async () => {
      const result = await manager.getStatusHistory('non-existent-ticket');

      expect(result).toEqual([]);
    });
  });

  describe('getCurrentStatus', () => {
    it('should return latest status for ticket', async () => {
      const mockStatusUpdates = [
        {
          ticketId: 'test-ticket-id',
          fromState: WorkflowState.INITIAL,
          toState: WorkflowState.ELIGIBILITY_CHECK,
          timestamp: new Date(Date.now() - 1000),
          metadata: {},
          priority: 'medium' as const,
          notificationRequired: false,
        },
        {
          ticketId: 'test-ticket-id',
          fromState: WorkflowState.ELIGIBILITY_CHECK,
          toState: WorkflowState.CATEGORY_ASSIGNMENT,
          timestamp: new Date(),
          metadata: {},
          priority: 'medium' as const,
          notificationRequired: false,
        },
      ];

      (manager as any).statusHistory.set('test-ticket-id', mockStatusUpdates);

      const result = await manager.getCurrentStatus('test-ticket-id');

      expect(result).toEqual(mockStatusUpdates[1]);
    });

    it('should return null for ticket with no history', async () => {
      const result = await manager.getCurrentStatus('non-existent-ticket');

      expect(result).toBeNull();
    });
  });

  describe('getStatusMetrics', () => {
    it('should calculate metrics correctly', async () => {
      const now = new Date();
      const earlier = new Date(now.getTime() - 60000); // 1 minute ago

      const mockHistory1 = [
        {
          ticketId: 'ticket-1',
          fromState: WorkflowState.INITIAL,
          toState: WorkflowState.ELIGIBILITY_CHECK,
          timestamp: earlier,
          metadata: {},
          priority: 'medium' as const,
          notificationRequired: false,
        },
        {
          ticketId: 'ticket-1',
          fromState: WorkflowState.ELIGIBILITY_CHECK,
          toState: WorkflowState.COMPLETED,
          timestamp: now,
          metadata: {},
          priority: 'critical' as const,
          notificationRequired: true,
        },
      ];

      const mockHistory2 = [
        {
          ticketId: 'ticket-2',
          fromState: WorkflowState.INITIAL,
          toState: WorkflowState.FAILED,
          timestamp: now,
          metadata: {},
          priority: 'critical' as const,
          notificationRequired: true,
        },
      ];

      (manager as any).statusHistory.set('ticket-1', mockHistory1);
      (manager as any).statusHistory.set('ticket-2', mockHistory2);

      const metrics = await manager.getStatusMetrics();

      expect(metrics).toEqual({
        totalTickets: 2,
        stateDistribution: {
          [WorkflowState.COMPLETED]: 1,
          [WorkflowState.FAILED]: 1,
        },
        averageProcessingTime: 60000, // 1 minute in milliseconds
        failureRate: 0.5, // 1 failed out of 2 total
      });
    });

    it('should handle empty metrics correctly', async () => {
      const metrics = await manager.getStatusMetrics();

      expect(metrics).toEqual({
        totalTickets: 0,
        stateDistribution: {},
        averageProcessingTime: 0,
        failureRate: 0,
      });
    });
  });

  describe('sendRealTimeNotification', () => {
    it('should emit real-time notification event', async () => {
      const mockStatusUpdate = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.FINANCE_PROCESSING,
        toState: WorkflowState.COMPLETED,
        timestamp: new Date(),
        metadata: {},
        priority: 'critical' as const,
        notificationRequired: true,
      };

      await (manager as any).sendRealTimeNotification(mockStatusUpdate);

      expect(eventEmitter.emit).toHaveBeenCalledWith('realtime.notification', {
        ticketId: 'test-ticket-id',
        status: WorkflowState.COMPLETED,
        priority: 'critical',
        timestamp: mockStatusUpdate.timestamp,
      });
    });

    it('should handle notification errors gracefully', async () => {
      eventEmitter.emit.mockImplementation(() => {
        throw new Error('Notification error');
      });

      const mockStatusUpdate = {
        ticketId: 'test-ticket-id',
        fromState: WorkflowState.FINANCE_PROCESSING,
        toState: WorkflowState.COMPLETED,
        timestamp: new Date(),
        metadata: {},
        priority: 'critical' as const,
        notificationRequired: true,
      };

      // Should not throw
      await expect(
        (manager as any).sendRealTimeNotification(mockStatusUpdate),
      ).resolves.toBeUndefined();
    });
  });
});

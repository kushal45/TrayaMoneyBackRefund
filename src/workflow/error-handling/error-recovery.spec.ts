import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WorkflowErrorRecoveryService,
  CompositeRecoveryStrategy,
  RetryRecoveryStrategy,
  FallbackRecoveryStrategy,
  EscalationRecoveryStrategy,
  ResetRecoveryStrategy,
} from './error-recovery';
import {
  WorkflowState,
  WorkflowContext,
  WorkflowError,
} from '../interfaces/workflow.interfaces';

describe('RetryRecoveryStrategy', () => {
  let strategy: RetryRecoveryStrategy;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RetryRecoveryStrategy],
    }).compile();

    strategy = module.get<RetryRecoveryStrategy>(RetryRecoveryStrategy);
  });

  describe('canRecover', () => {
    it('should allow recovery for retryable errors within limit', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.ELIGIBILITY_CHECK,
        event: 'ELIGIBILITY_CHECKED',
        error: 'Network timeout',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(true);
    });

    it('should not allow recovery when max retries exceeded', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.ELIGIBILITY_CHECK,
        event: 'ELIGIBILITY_CHECKED',
        error: 'Network timeout',
        retryCount: 3,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(false);
    });

    it('should not allow recovery for non-retryable errors', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.ELIGIBILITY_CHECK,
        event: 'ELIGIBILITY_CHECKED',
        error: 'Invalid user data',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(false);
    });
  });

  describe('getRecoveryAction', () => {
    it('should provide correct recovery action description', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.ELIGIBILITY_CHECK,
        event: 'ELIGIBILITY_CHECKED',
        error: 'Network timeout',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const action = strategy.getRecoveryAction(error, context);
      expect(action).toBe('Retry attempt 2/3');
    });
  });

  describe('recover', () => {
    it('should increment retry count and update metadata', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.ELIGIBILITY_CHECK,
        event: 'ELIGIBILITY_CHECKED',
        error: 'Network timeout',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.ELIGIBILITY_CHECK,
        errors: [error],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await strategy.recover(error, context);

      expect(result.metadata.lastRecoveryStrategy).toBe(
        'RetryRecoveryStrategy',
      );
      expect(result.metadata.lastRecoveryTime).toBeInstanceOf(Date);
      expect(result.metadata.recoveryAttempt).toBe(2);
      expect(result.errors[0].retryCount).toBe(2);
      expect(result.errors[0].recoveryAttempts).toBe(1);
    });
  });

  describe('strategy properties', () => {
    it('should have correct strategy name', () => {
      expect(strategy.getStrategyName()).toBe('RetryRecoveryStrategy');
    });

    it('should have correct max retries', () => {
      expect(strategy.getMaxRetries()).toBe(3);
    });
  });
});

describe('FallbackRecoveryStrategy', () => {
  let strategy: FallbackRecoveryStrategy;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FallbackRecoveryStrategy],
    }).compile();

    strategy = module.get<FallbackRecoveryStrategy>(FallbackRecoveryStrategy);
  });

  describe('canRecover', () => {
    it('should allow recovery from DOCTOR_ASSIGNMENT state', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'No available doctors',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(true);
    });

    it('should allow recovery from DOCTOR_CONSULTATION state', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_CONSULTATION,
        event: 'DOCTOR_CONSULTATION_STARTED',
        error: 'Doctor unavailable',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_CONSULTATION,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(true);
    });

    it('should not allow recovery from other states', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.FINANCE_PROCESSING,
        event: 'FINANCE_APPROVED',
        error: 'Payment gateway error',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.FINANCE_PROCESSING,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(false);
    });
  });

  describe('recover', () => {
    it('should switch from DOCTOR_ASSIGNMENT to COMPLAINTS_ASSIGNMENT', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'No available doctors',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        category: 'A',
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await strategy.recover(error, context);

      expect(result.currentState).toBe(WorkflowState.COMPLAINTS_ASSIGNMENT);
      expect(result.category).toBe('B');
      expect(result.metadata.lastRecoveryStrategy).toBe(
        'FallbackRecoveryStrategy',
      );
      expect(result.metadata.fallbackReason).toBe('No available doctors');
      expect(result.metadata.originalCategory).toBe('A');
    });

    it('should switch from DOCTOR_CONSULTATION to COMPLAINTS_REVIEW', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_CONSULTATION,
        event: 'DOCTOR_CONSULTATION_STARTED',
        error: 'Doctor unavailable',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_CONSULTATION,
        category: 'A',
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await strategy.recover(error, context);

      expect(result.currentState).toBe(WorkflowState.COMPLAINTS_REVIEW);
      expect(result.category).toBe('B');
    });

    it('should throw error for unsupported states', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.FINANCE_PROCESSING,
        event: 'FINANCE_APPROVED',
        error: 'Unsupported state',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.FINANCE_PROCESSING,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await expect(strategy.recover(error, context)).rejects.toThrow(
        'No fallback available for state: FINANCE_PROCESSING',
      );
    });
  });

  describe('strategy properties', () => {
    it('should have correct strategy name', () => {
      expect(strategy.getStrategyName()).toBe('FallbackRecoveryStrategy');
    });

    it('should have correct max retries', () => {
      expect(strategy.getMaxRetries()).toBe(1);
    });
  });
});

describe('EscalationRecoveryStrategy', () => {
  let strategy: EscalationRecoveryStrategy;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EscalationRecoveryStrategy,
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    strategy = module.get<EscalationRecoveryStrategy>(
      EscalationRecoveryStrategy,
    );
    eventEmitter = module.get(EventEmitter2);
  });

  describe('canRecover', () => {
    it('should always allow recovery (last resort)', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.FINANCE_PROCESSING,
        event: 'FINANCE_APPROVED',
        error: 'Critical system failure',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.FINANCE_PROCESSING,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(strategy.canRecover(error, context)).toBe(true);
    });
  });

  describe('recover', () => {
    it('should escalate to ESCALATED state and emit event', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.FINANCE_PROCESSING,
        event: 'FINANCE_APPROVED',
        error: 'Critical system failure',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.FINANCE_PROCESSING,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await strategy.recover(error, context);

      expect(result.currentState).toBe(WorkflowState.ESCALATED);
      expect(result.metadata.lastRecoveryStrategy).toBe(
        'EscalationRecoveryStrategy',
      );
      expect(result.metadata.escalationReason).toBe('Critical system failure');
      expect(result.metadata.requiresManualIntervention).toBe(true);

      expect(eventEmitter.emit).toHaveBeenCalledWith('workflow.escalated', {
        context,
        error,
        escalationReason: 'Automatic escalation due to recovery failure',
      });
    });
  });

  describe('strategy properties', () => {
    it('should have correct strategy name', () => {
      expect(strategy.getStrategyName()).toBe('EscalationRecoveryStrategy');
    });

    it('should have correct max retries', () => {
      expect(strategy.getMaxRetries()).toBe(1);
    });
  });
});

describe('ResetRecoveryStrategy', () => {
  let strategy: ResetRecoveryStrategy;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ResetRecoveryStrategy],
    }).compile();

    strategy = module.get<ResetRecoveryStrategy>(ResetRecoveryStrategy);
  });

  describe('canRecover', () => {
    it('should allow recovery for states with stable predecessors', () => {
      const testCases = [
        { state: WorkflowState.ELIGIBILITY_CHECK, canRecover: true },
        { state: WorkflowState.CATEGORY_ASSIGNMENT, canRecover: true },
        { state: WorkflowState.DOCTOR_ASSIGNMENT, canRecover: true },
        { state: WorkflowState.COMPLAINTS_ASSIGNMENT, canRecover: true },
        { state: WorkflowState.FAILED, canRecover: true },
        { state: WorkflowState.FINANCE_PROCESSING, canRecover: false },
        { state: WorkflowState.COMPLETED, canRecover: false },
        { state: WorkflowState.ESCALATED, canRecover: false },
      ];

      testCases.forEach(({ state, canRecover }) => {
        const error: WorkflowError = {
          timestamp: new Date(),
          state,
          event: 'TEST_EVENT',
          error: 'Test error',
          retryCount: 0,
          canRetry: true,
        };

        const context: WorkflowContext = {
          ticketId: 'test-id',
          userId: 'test-user',
          currentState: state,
          errors: [],
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        expect(strategy.canRecover(error, context)).toBe(canRecover);
      });
    });
  });

  describe('recover', () => {
    it('should reset to stable predecessor state', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Assignment failed',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await strategy.recover(error, context);

      expect(result.currentState).toBe(WorkflowState.CATEGORY_ASSIGNMENT);
      expect(result.metadata.lastRecoveryStrategy).toBe(
        'ResetRecoveryStrategy',
      );
      expect(result.metadata.resetFrom).toBe(WorkflowState.DOCTOR_ASSIGNMENT);
      expect(result.metadata.resetReason).toBe('Assignment failed');
    });

    it('should throw error when no stable state available', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.FINANCE_PROCESSING,
        event: 'FINANCE_APPROVED',
        error: 'Cannot reset from finance',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.FINANCE_PROCESSING,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await expect(strategy.recover(error, context)).rejects.toThrow(
        'No stable state available for reset',
      );
    });
  });

  describe('strategy properties', () => {
    it('should have correct strategy name', () => {
      expect(strategy.getStrategyName()).toBe('ResetRecoveryStrategy');
    });

    it('should have correct max retries', () => {
      expect(strategy.getMaxRetries()).toBe(1);
    });
  });
});

describe('CompositeRecoveryStrategy', () => {
  let strategy: CompositeRecoveryStrategy;
  let retryStrategy: jest.Mocked<RetryRecoveryStrategy>;
  let fallbackStrategy: jest.Mocked<FallbackRecoveryStrategy>;
  let resetStrategy: jest.Mocked<ResetRecoveryStrategy>;
  let escalationStrategy: jest.Mocked<EscalationRecoveryStrategy>;

  beforeEach(async () => {
    const mockRetryStrategy = {
      canRecover: jest.fn(),
      getRecoveryAction: jest.fn(),
      recover: jest.fn(),
      getStrategyName: jest.fn().mockReturnValue('RetryRecoveryStrategy'),
      getMaxRetries: jest.fn().mockReturnValue(3),
    };

    const mockFallbackStrategy = {
      canRecover: jest.fn(),
      getRecoveryAction: jest.fn(),
      recover: jest.fn(),
      getStrategyName: jest.fn().mockReturnValue('FallbackRecoveryStrategy'),
      getMaxRetries: jest.fn().mockReturnValue(1),
    };

    const mockResetStrategy = {
      canRecover: jest.fn(),
      getRecoveryAction: jest.fn(),
      recover: jest.fn(),
      getStrategyName: jest.fn().mockReturnValue('ResetRecoveryStrategy'),
      getMaxRetries: jest.fn().mockReturnValue(1),
    };

    const mockEscalationStrategy = {
      canRecover: jest.fn(),
      getRecoveryAction: jest.fn(),
      recover: jest.fn(),
      getStrategyName: jest.fn().mockReturnValue('EscalationRecoveryStrategy'),
      getMaxRetries: jest.fn().mockReturnValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompositeRecoveryStrategy,
        { provide: RetryRecoveryStrategy, useValue: mockRetryStrategy },
        { provide: FallbackRecoveryStrategy, useValue: mockFallbackStrategy },
        { provide: ResetRecoveryStrategy, useValue: mockResetStrategy },
        {
          provide: EscalationRecoveryStrategy,
          useValue: mockEscalationStrategy,
        },
      ],
    }).compile();

    strategy = module.get<CompositeRecoveryStrategy>(CompositeRecoveryStrategy);
    retryStrategy = module.get(RetryRecoveryStrategy);
    fallbackStrategy = module.get(FallbackRecoveryStrategy);
    resetStrategy = module.get(ResetRecoveryStrategy);
    escalationStrategy = module.get(EscalationRecoveryStrategy);
  });

  describe('canRecover', () => {
    it('should return true if any strategy can recover', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      retryStrategy.canRecover.mockReturnValue(false);
      fallbackStrategy.canRecover.mockReturnValue(true);
      resetStrategy.canRecover.mockReturnValue(false);
      escalationStrategy.canRecover.mockReturnValue(true);

      expect(strategy.canRecover(error, context)).toBe(true);
    });

    it('should return false if no strategy can recover', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.COMPLETED,
        event: 'TEST_EVENT',
        error: 'Test error',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.COMPLETED,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      retryStrategy.canRecover.mockReturnValue(false);
      fallbackStrategy.canRecover.mockReturnValue(false);
      resetStrategy.canRecover.mockReturnValue(false);
      escalationStrategy.canRecover.mockReturnValue(false);

      expect(strategy.canRecover(error, context)).toBe(false);
    });
  });

  describe('getRecoveryAction', () => {
    it('should return action from first available strategy', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      retryStrategy.canRecover.mockReturnValue(true);
      retryStrategy.getRecoveryAction.mockReturnValue('Retry attempt 2/3');

      const action = strategy.getRecoveryAction(error, context);

      expect(action).toBe('Retry attempt 2/3');
      expect(retryStrategy.getRecoveryAction).toHaveBeenCalledWith(
        error,
        context,
      );
    });

    it('should return default message when no strategy available', () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.COMPLETED,
        event: 'TEST_EVENT',
        error: 'Test error',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.COMPLETED,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      retryStrategy.canRecover.mockReturnValue(false);
      fallbackStrategy.canRecover.mockReturnValue(false);
      resetStrategy.canRecover.mockReturnValue(false);
      escalationStrategy.canRecover.mockReturnValue(false);

      const action = strategy.getRecoveryAction(error, context);

      expect(action).toBe('No recovery action available');
    });
  });

  describe('recover', () => {
    it('should use first available strategy', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const recoveredContext = {
        ...context,
        metadata: { recoveryStrategy: 'retry' },
      };

      retryStrategy.canRecover.mockReturnValue(true);
      retryStrategy.recover.mockResolvedValue(recoveredContext);

      const result = await strategy.recover(error, context);

      expect(result).toEqual(recoveredContext);
      expect(retryStrategy.recover).toHaveBeenCalledWith(error, context);
    });

    it('should try next strategy if current one fails', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const recoveredContext = {
        ...context,
        metadata: { recoveryStrategy: 'fallback' },
      };

      retryStrategy.canRecover.mockReturnValue(true);
      retryStrategy.recover.mockRejectedValue(new Error('Retry failed'));
      fallbackStrategy.canRecover.mockReturnValue(true);
      fallbackStrategy.recover.mockResolvedValue(recoveredContext);

      const result = await strategy.recover(error, context);

      expect(result).toEqual(recoveredContext);
      expect(retryStrategy.recover).toHaveBeenCalledWith(error, context);
      expect(fallbackStrategy.recover).toHaveBeenCalledWith(error, context);
    });

    it('should throw error if all strategies fail', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      retryStrategy.canRecover.mockReturnValue(true);
      retryStrategy.recover.mockRejectedValue(new Error('Retry failed'));
      fallbackStrategy.canRecover.mockReturnValue(true);
      fallbackStrategy.recover.mockRejectedValue(new Error('Fallback failed'));
      resetStrategy.canRecover.mockReturnValue(true);
      resetStrategy.recover.mockRejectedValue(new Error('Reset failed'));
      escalationStrategy.canRecover.mockReturnValue(true);
      escalationStrategy.recover.mockRejectedValue(
        new Error('Escalation failed'),
      );

      await expect(strategy.recover(error, context)).rejects.toThrow(
        'All recovery strategies failed',
      );
    });
  });

  describe('strategy properties', () => {
    it('should have correct strategy name', () => {
      expect(strategy.getStrategyName()).toBe('CompositeRecoveryStrategy');
    });

    it('should return max retries from all strategies', () => {
      expect(strategy.getMaxRetries()).toBe(3); // Max from retry strategy
    });
  });
});

describe('WorkflowErrorRecoveryService', () => {
  let service: WorkflowErrorRecoveryService;
  let compositeStrategy: jest.Mocked<CompositeRecoveryStrategy>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    const mockCompositeStrategy = {
      canRecover: jest.fn(),
      getRecoveryAction: jest.fn(),
      recover: jest.fn(),
      getStrategyName: jest.fn().mockReturnValue('CompositeRecoveryStrategy'),
      getMaxRetries: jest.fn().mockReturnValue(3),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowErrorRecoveryService,
        { provide: CompositeRecoveryStrategy, useValue: mockCompositeStrategy },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<WorkflowErrorRecoveryService>(
      WorkflowErrorRecoveryService,
    );
    compositeStrategy = module.get(CompositeRecoveryStrategy);
    eventEmitter = module.get(EventEmitter2);
  });

  describe('attemptRecovery', () => {
    it('should successfully recover and emit success event', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const recoveredContext = {
        ...context,
        metadata: { recovered: true },
      };

      compositeStrategy.canRecover.mockReturnValue(true);
      compositeStrategy.getRecoveryAction.mockReturnValue('Retry attempt 1/3');
      compositeStrategy.recover.mockResolvedValue(recoveredContext);

      const result = await service.attemptRecovery(error, context);

      expect(result).toEqual(recoveredContext);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.recovery.success',
        {
          ticketId: context.ticketId,
          error,
          recoveryAction: 'Retry attempt 1/3',
          recoveredContext,
        },
      );
    });

    it('should handle recovery failure and emit failure event', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 0,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      compositeStrategy.canRecover.mockReturnValue(true);
      compositeStrategy.recover.mockRejectedValue(new Error('Recovery failed'));

      await expect(service.attemptRecovery(error, context)).rejects.toThrow(
        'Recovery failed: Recovery failed',
      );

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'workflow.recovery.failed',
        {
          ticketId: context.ticketId,
          originalError: error,
          recoveryError: 'Recovery failed',
        },
      );
    });

    it('should throw error when no recovery possible', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.COMPLETED,
        event: 'TEST_EVENT',
        error: 'Test error',
        retryCount: 0,
        canRetry: false,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.COMPLETED,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      compositeStrategy.canRecover.mockReturnValue(false);

      await expect(service.attemptRecovery(error, context)).rejects.toThrow(
        'No recovery strategy available',
      );
    });
  });

  describe('getRecoveryStrategy', () => {
    it('should return recovery strategy information', async () => {
      const error: WorkflowError = {
        timestamp: new Date(),
        state: WorkflowState.DOCTOR_ASSIGNMENT,
        event: 'DOCTOR_ASSIGNED',
        error: 'Test error',
        retryCount: 1,
        canRetry: true,
      };

      const context: WorkflowContext = {
        ticketId: 'test-id',
        userId: 'test-user',
        currentState: WorkflowState.DOCTOR_ASSIGNMENT,
        errors: [],
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      compositeStrategy.canRecover.mockReturnValue(true);
      compositeStrategy.getRecoveryAction.mockReturnValue('Retry attempt 2/3');
      compositeStrategy.getMaxRetries.mockReturnValue(3);

      const result = await service.getRecoveryStrategy(error, context);

      expect(result).toEqual({
        canRecover: true,
        action: 'Retry attempt 2/3',
        maxRetries: 3,
        currentRetries: 1,
        estimatedRecoveryTime: expect.any(Number),
      });
    });
  });

  describe('getRecoveryMetrics', () => {
    it('should calculate recovery metrics correctly', async () => {
      // Set up some mock recovery history
      const mockErrors = [
        {
          timestamp: new Date(),
          state: WorkflowState.DOCTOR_ASSIGNMENT,
          event: 'DOCTOR_ASSIGNED',
          error: 'Network timeout',
          retryCount: 2,
          canRetry: true,
          recoveryAttempts: 2,
          recoveryFailed: false,
        },
        {
          timestamp: new Date(),
          state: WorkflowState.FINANCE_PROCESSING,
          event: 'FINANCE_APPROVED',
          error: 'Finance Payment gateway error',
          retryCount: 1,
          canRetry: true,
          recoveryAttempts: 1,
          recoveryFailed: true,
        },
      ];

      (service as any).recoveryHistory.set('ticket-1', mockErrors);

      const metrics = await service.getRecoveryMetrics();

      expect(metrics).toEqual({
        totalRecoveryAttempts: 3, // 2 + 1
        successfulRecoveries: 1, // First error succeeded
        failedRecoveries: 1, // Second error failed
        successRate: 1 / 3, // 1 successful out of 3 attempts
        errorTypeDistribution: {
          Network: 1,
          Finance: 1,
        },
        totalTicketsWithErrors: 1,
      });
    });

    it('should handle empty metrics', async () => {
      const metrics = await service.getRecoveryMetrics();

      expect(metrics).toEqual({
        totalRecoveryAttempts: 0,
        successfulRecoveries: 0,
        failedRecoveries: 0,
        successRate: 0,
        errorTypeDistribution: {},
        totalTicketsWithErrors: 0,
      });
    });
  });

  describe('getRecoveryHistory', () => {
    it('should return recovery history for ticket', async () => {
      const mockErrors = [
        {
          timestamp: new Date(),
          state: WorkflowState.DOCTOR_ASSIGNMENT,
          event: 'DOCTOR_ASSIGNED',
          error: 'Test error',
          retryCount: 0,
          canRetry: true,
        },
      ];

      (service as any).recoveryHistory.set('test-ticket-id', mockErrors);

      const result = await service.getRecoveryHistory('test-ticket-id');

      expect(result).toEqual(mockErrors);
    });

    it('should return empty array for ticket with no history', async () => {
      const result = await service.getRecoveryHistory('non-existent-ticket');

      expect(result).toEqual([]);
    });
  });
});

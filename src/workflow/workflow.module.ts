import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

// Entities
import { Ticket } from '../tickets/entities/ticket.entity';

// Core Modules
import { EligibilityModule } from '../eligibility/eligibility.module';
import { DoctorModule } from '../doctor/doctor.module';
import { ComplaintsModule } from '../complaints/complaints.module';
import { FinanceModule } from '../finance/finance.module';
import { CommunicationsModule } from '../communications/communications.module';

// State Machine
import { WorkflowStateMachine } from './state-machine/workflow-state-machine';

// Orchestrator and Commands
import {
  WorkflowOrchestrator,
  StartWorkflowCommand,
  CategoryAssignmentCommand,
  DoctorAssignmentCommand,
  ComplaintsAssignmentCommand,
  DoctorConsultationCommand,
  ComplaintsReviewCommand,
  FinanceProcessingCommand,
} from './orchestrator/workflow-orchestrator';

// Status Management
import {
  WorkflowStatusManager,
  StatusUpdateFactory,
  CommunicationTemplateFactory,
  CommunicationAutomationService,
} from './managers/status-manager';

// Error Recovery
import {
  WorkflowErrorRecoveryService,
  CompositeRecoveryStrategy,
  RetryRecoveryStrategy,
  FallbackRecoveryStrategy,
  EscalationRecoveryStrategy,
  ResetRecoveryStrategy,
} from './error-handling/error-recovery';

// Controller
import { WorkflowController } from './workflow.controller';

@Module({
  imports: [
    // TypeORM for database entities
    TypeOrmModule.forFeature([Ticket]),
    
    // Event system for workflow events
    EventEmitterModule.forRoot({
      // Use this instance throughout the app
      global: true,
      // Set this to `true` to use wildcards
      wildcard: false,
      // The delimiter used to segment namespaces
      delimiter: '.',
      // Set this to `true` if you want to emit the newListener event
      newListener: false,
      // Set this to `true` if you want to emit the removeListener event
      removeListener: false,
      // The maximum amount of listeners that can be assigned to an event
      maxListeners: 20,
      // Show event name in memory leak message when more than maximum amount of listeners is assigned
      verboseMemoryLeak: false,
      // Disable throwing uncaughtException if an error event is emitted and it has no listeners
      ignoreErrors: false,
    }),
    
    // Schedule module for cron jobs
    ScheduleModule.forRoot(),
    
    // Core service modules
    EligibilityModule,
    DoctorModule,
    ComplaintsModule,
    FinanceModule,
    CommunicationsModule,
  ],
  providers: [
    // State Machine
    WorkflowStateMachine,
    
    // Command Pattern - Individual Commands
    StartWorkflowCommand,
    CategoryAssignmentCommand,
    DoctorAssignmentCommand,
    ComplaintsAssignmentCommand,
    DoctorConsultationCommand,
    ComplaintsReviewCommand,
    FinanceProcessingCommand,
    
    // Main Orchestrator
    WorkflowOrchestrator,
    
    // Factory Pattern - Status and Template Factories
    StatusUpdateFactory,
    CommunicationTemplateFactory,
    
    // Observer Pattern - Status Management and Communication Automation
    WorkflowStatusManager,
    CommunicationAutomationService,
    
    // Strategy Pattern - Error Recovery Strategies
    RetryRecoveryStrategy,
    FallbackRecoveryStrategy,
    EscalationRecoveryStrategy,
    ResetRecoveryStrategy,
    CompositeRecoveryStrategy,
    WorkflowErrorRecoveryService,
  ],
  controllers: [WorkflowController],
  exports: [
    // Export main services for use in other modules
    WorkflowOrchestrator,
    WorkflowStateMachine,
    WorkflowStatusManager,
    WorkflowErrorRecoveryService,
    CommunicationAutomationService,
  ],
})
export class WorkflowModule {}
import {
  Controller,
  Post,
  Get,
  Put,
  Param,
  Body,
  Query,
  HttpStatus,
  Logger,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { IsString, IsEnum, IsNotEmpty } from 'class-validator';
import { WorkflowOrchestrator } from './orchestrator/workflow-orchestrator';
import { WorkflowStatusManager } from './managers/status-manager';
import { WorkflowErrorRecoveryService } from './error-handling/error-recovery';
import {
  WorkflowContext,
  WorkflowState,
  WorkflowEvent,
  StatusUpdate,
} from './interfaces/workflow.interfaces';

/**
 * Data Transfer Objects
 */
export class StartWorkflowDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @IsString()
  @IsNotEmpty()
  userId: string;
}

export class ProcessEventDto {
  @IsEnum(WorkflowEvent)
  @IsNotEmpty()
  event: WorkflowEvent;
}

export class WorkflowResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: Date;

  constructor(success: boolean, data?: T, error?: string) {
    this.success = success;
    this.data = data;
    this.error = error;
    this.timestamp = new Date();
  }

  static success<T>(data: T): WorkflowResponse<T> {
    return new WorkflowResponse(true, data);
  }

  static error(error: string): WorkflowResponse {
    return new WorkflowResponse(false, undefined, error);
  }
}

@ApiTags('workflow')
@Controller('workflow')
export class WorkflowController {
  private readonly logger = new Logger(WorkflowController.name);

  constructor(
    private readonly workflowOrchestrator: WorkflowOrchestrator,
    private readonly statusManager: WorkflowStatusManager,
    private readonly errorRecovery: WorkflowErrorRecoveryService,
  ) {}

  @Post('start')
  @ApiOperation({ summary: 'Start a new workflow for a ticket' })
  @ApiResponse({ status: 201, description: 'Workflow started successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request data' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async startWorkflow(
    @Body(ValidationPipe) startDto: StartWorkflowDto,
  ): Promise<WorkflowResponse<WorkflowContext>> {
    try {
      this.logger.log(
        `Starting workflow for ticket: ${startDto.ticketId}, user: ${startDto.userId}`,
      );

      if (!startDto.ticketId || !startDto.userId) {
        throw new BadRequestException('ticketId and userId are required');
      }

      const context = await this.workflowOrchestrator.startWorkflow(
        startDto.ticketId,
        startDto.userId,
      );

      return WorkflowResponse.success(context);
    } catch (error) {
      this.logger.error(
        `Error starting workflow: ${error.message}`,
        error.stack,
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new InternalServerErrorException('Failed to start workflow');
    }
  }

  @Put(':ticketId/event')
  @ApiOperation({ summary: 'Process a workflow event for a specific ticket' })
  @ApiParam({ name: 'ticketId', description: 'The ticket ID' })
  @ApiResponse({ status: 200, description: 'Event processed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid event or ticket ID' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async processEvent(
    @Param('ticketId') ticketId: string,
    @Body(ValidationPipe) eventDto: ProcessEventDto,
  ): Promise<WorkflowResponse<WorkflowContext>> {
    try {
      this.logger.log(
        `Processing event ${eventDto.event} for ticket: ${ticketId}`,
      );

      if (!ticketId || !eventDto.event) {
        throw new BadRequestException('ticketId and event are required');
      }

      // Get current workflow state
      const currentState =
        await this.workflowOrchestrator.getCurrentWorkflowState(ticketId);
      if (!currentState) {
        throw new NotFoundException(
          `Workflow not found for ticket: ${ticketId}`,
        );
      }

      // Create context for event processing
      const context: WorkflowContext = {
        ticketId,
        userId: '', // Would be fetched from database in real implementation
        currentState,
        errors: [],
        metadata: {},
        communicationAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedContext = await this.workflowOrchestrator.processEvent(
        eventDto.event,
        context,
      );

      return WorkflowResponse.success(updatedContext);
    } catch (error) {
      this.logger.error(
        `Error processing event: ${error.message}`,
        error.stack,
      );

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      throw new InternalServerErrorException('Failed to process event');
    }
  }

  @Get(':ticketId/status')
  @ApiOperation({ summary: 'Get current status of a workflow' })
  @ApiParam({ name: 'ticketId', description: 'The ticket ID' })
  @ApiResponse({ status: 200, description: 'Status retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  async getWorkflowStatus(@Param('ticketId') ticketId: string): Promise<
    WorkflowResponse<{
      currentState: WorkflowState | null;
      statusUpdate: StatusUpdate | null;
    }>
  > {
    try {
      this.logger.log(`Getting workflow status for ticket: ${ticketId}`);

      const currentState =
        await this.workflowOrchestrator.getCurrentWorkflowState(ticketId);
      const statusUpdate = await this.statusManager.getCurrentStatus(ticketId);

      if (!currentState && !statusUpdate) {
        throw new NotFoundException(
          `Workflow not found for ticket: ${ticketId}`,
        );
      }

      return WorkflowResponse.success({
        currentState,
        statusUpdate,
      });
    } catch (error) {
      this.logger.error(
        `Error getting workflow status: ${error.message}`,
        error.stack,
      );

      if (error instanceof NotFoundException) {
        throw error;
      }

      throw new InternalServerErrorException('Failed to get workflow status');
    }
  }

  @Get(':ticketId/history')
  @ApiOperation({ summary: 'Get workflow history for a ticket' })
  @ApiParam({ name: 'ticketId', description: 'The ticket ID' })
  @ApiResponse({ status: 200, description: 'History retrieved successfully' })
  async getWorkflowHistory(@Param('ticketId') ticketId: string): Promise<
    WorkflowResponse<{
      workflowHistory: WorkflowContext[];
      statusHistory: StatusUpdate[];
    }>
  > {
    try {
      this.logger.log(`Getting workflow history for ticket: ${ticketId}`);

      const [workflowHistory, statusHistory] = await Promise.all([
        this.workflowOrchestrator.getWorkflowHistory(ticketId),
        this.statusManager.getStatusHistory(ticketId),
      ]);

      return WorkflowResponse.success({
        workflowHistory,
        statusHistory,
      });
    } catch (error) {
      this.logger.error(
        `Error getting workflow history: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get workflow history');
    }
  }

  @Post(':ticketId/retry')
  @ApiOperation({ summary: 'Retry a failed workflow' })
  @ApiParam({ name: 'ticketId', description: 'The ticket ID' })
  @ApiResponse({
    status: 200,
    description: 'Workflow retry initiated successfully',
  })
  @ApiResponse({ status: 404, description: 'Ticket not found' })
  @ApiResponse({
    status: 400,
    description: 'Workflow is not in a failed state',
  })
  async retryWorkflow(
    @Param('ticketId') ticketId: string,
  ): Promise<WorkflowResponse<WorkflowContext>> {
    try {
      this.logger.log(`Retrying workflow for ticket: ${ticketId}`);

      const currentState =
        await this.workflowOrchestrator.getCurrentWorkflowState(ticketId);

      if (!currentState) {
        throw new NotFoundException(
          `Workflow not found for ticket: ${ticketId}`,
        );
      }

      if (currentState !== WorkflowState.FAILED) {
        throw new BadRequestException(
          `Workflow is not in failed state. Current state: ${currentState}`,
        );
      }

      const context =
        await this.workflowOrchestrator.retryFailedWorkflow(ticketId);

      return WorkflowResponse.success(context);
    } catch (error) {
      this.logger.error(
        `Error retrying workflow: ${error.message}`,
        error.stack,
      );

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      throw new InternalServerErrorException('Failed to retry workflow');
    }
  }

  @Get('metrics/status')
  @ApiOperation({ summary: 'Get workflow status metrics' })
  @ApiResponse({ status: 200, description: 'Metrics retrieved successfully' })
  async getStatusMetrics(): Promise<WorkflowResponse<Record<string, any>>> {
    try {
      this.logger.log('Getting workflow status metrics');

      const metrics = await this.statusManager.getStatusMetrics();

      return WorkflowResponse.success(metrics);
    } catch (error) {
      this.logger.error(
        `Error getting status metrics: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get status metrics');
    }
  }

  @Get('metrics/recovery')
  @ApiOperation({ summary: 'Get workflow recovery metrics' })
  @ApiResponse({
    status: 200,
    description: 'Recovery metrics retrieved successfully',
  })
  async getRecoveryMetrics(): Promise<WorkflowResponse<Record<string, any>>> {
    try {
      this.logger.log('Getting workflow recovery metrics');

      const metrics = await this.errorRecovery.getRecoveryMetrics();

      return WorkflowResponse.success(metrics);
    } catch (error) {
      this.logger.error(
        `Error getting recovery metrics: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get recovery metrics');
    }
  }

  @Get(':ticketId/recovery-history')
  @ApiOperation({ summary: 'Get recovery history for a ticket' })
  @ApiParam({ name: 'ticketId', description: 'The ticket ID' })
  @ApiResponse({
    status: 200,
    description: 'Recovery history retrieved successfully',
  })
  async getRecoveryHistory(
    @Param('ticketId') ticketId: string,
  ): Promise<WorkflowResponse<any>> {
    try {
      this.logger.log(`Getting recovery history for ticket: ${ticketId}`);

      const recoveryHistory =
        await this.errorRecovery.getRecoveryHistory(ticketId);

      return WorkflowResponse.success({
        ticketId,
        recoveryHistory,
        totalRecoveryAttempts: recoveryHistory.length,
      });
    } catch (error) {
      this.logger.error(
        `Error getting recovery history: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get recovery history');
    }
  }

  @Get('states')
  @ApiOperation({ summary: 'Get all available workflow states' })
  @ApiResponse({
    status: 200,
    description: 'Workflow states retrieved successfully',
  })
  async getWorkflowStates(): Promise<
    WorkflowResponse<{
      states: string[];
      description: Record<string, string>;
    }>
  > {
    try {
      const states = Object.values(WorkflowState);
      const description: Record<string, string> = {
        [WorkflowState.INITIAL]: 'Initial state when workflow starts',
        [WorkflowState.ELIGIBILITY_CHECK]:
          'Checking user eligibility for refund',
        [WorkflowState.CATEGORY_ASSIGNMENT]:
          'Assigning ticket to appropriate category',
        [WorkflowState.DOCTOR_ASSIGNMENT]:
          'Assigning ticket to doctor (Category A)',
        [WorkflowState.COMPLAINTS_ASSIGNMENT]:
          'Assigning ticket to complaints team (Category B)',
        [WorkflowState.DOCTOR_CONSULTATION]: 'Doctor consultation in progress',
        [WorkflowState.COMPLAINTS_REVIEW]: 'Complaints team review in progress',
        [WorkflowState.FINANCE_PROCESSING]: 'Processing refund through finance',
        [WorkflowState.COMMUNICATION_PENDING]: 'Waiting for user communication',
        [WorkflowState.COMPLETED]: 'Workflow completed successfully',
        [WorkflowState.FAILED]: 'Workflow failed and requires intervention',
        [WorkflowState.ESCALATED]: 'Workflow escalated for manual intervention',
      };

      return WorkflowResponse.success({
        states,
        description,
      });
    } catch (error) {
      this.logger.error(
        `Error getting workflow states: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get workflow states');
    }
  }

  @Get('events')
  @ApiOperation({ summary: 'Get all available workflow events' })
  @ApiResponse({
    status: 200,
    description: 'Workflow events retrieved successfully',
  })
  async getWorkflowEvents(): Promise<
    WorkflowResponse<{
      events: string[];
      description: Record<string, string>;
    }>
  > {
    try {
      const events = Object.values(WorkflowEvent);
      const description: Record<string, string> = {
        [WorkflowEvent.START_REFUND_REQUEST]:
          'Start a new refund request workflow',
        [WorkflowEvent.ELIGIBILITY_CHECKED]: 'Eligibility check completed',
        [WorkflowEvent.CATEGORY_ASSIGNED]: 'Category assigned to ticket',
        [WorkflowEvent.DOCTOR_ASSIGNED]: 'Doctor assigned to ticket',
        [WorkflowEvent.COMPLAINTS_ASSIGNED]:
          'Complaints team assigned to ticket',
        [WorkflowEvent.DOCTOR_CONSULTATION_STARTED]:
          'Doctor consultation started',
        [WorkflowEvent.DOCTOR_CONSULTATION_COMPLETED]:
          'Doctor consultation completed',
        [WorkflowEvent.COMPLAINTS_REVIEW_STARTED]: 'Complaints review started',
        [WorkflowEvent.COMPLAINTS_REVIEW_COMPLETED]:
          'Complaints review completed',
        [WorkflowEvent.FINANCE_APPROVED]: 'Finance approved refund',
        [WorkflowEvent.REFUND_PROCESSED]: 'Refund processed successfully',
        [WorkflowEvent.COMMUNICATION_SENT]: 'Communication sent to user',
        [WorkflowEvent.ERROR_OCCURRED]: 'An error occurred in the workflow',
        [WorkflowEvent.ESCALATION_REQUIRED]: 'Manual escalation required',
      };

      return WorkflowResponse.success({
        events,
        description,
      });
    } catch (error) {
      this.logger.error(
        `Error getting workflow events: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException('Failed to get workflow events');
    }
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check for workflow system' })
  @ApiResponse({ status: 200, description: 'System is healthy' })
  async healthCheck(): Promise<
    WorkflowResponse<{
      status: string;
      timestamp: Date;
      components: Record<string, boolean>;
    }>
  > {
    try {
      // Check if all components are working
      const components = {
        orchestrator: !!this.workflowOrchestrator,
        statusManager: !!this.statusManager,
        errorRecovery: !!this.errorRecovery,
      };

      const allHealthy = Object.values(components).every(
        (component) => component,
      );

      return WorkflowResponse.success({
        status: allHealthy ? 'healthy' : 'degraded',
        timestamp: new Date(),
        components,
      });
    } catch (error) {
      this.logger.error(
        `Error during health check: ${error.message}`,
        error.stack,
      );

      return WorkflowResponse.success({
        status: 'unhealthy',
        timestamp: new Date(),
        components: {
          orchestrator: false,
          statusManager: false,
          errorRecovery: false,
        },
      });
    }
  }
}

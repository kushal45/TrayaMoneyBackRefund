import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  ClassSerializerInterceptor,
  ParseUUIDPipe,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import {
  CreateRefundRequestDto,
  ListTicketsDto,
  UpdateVerdictDto,
  TicketResponseDto,
  TicketListResponseDto,
  CreateTicketResponseDto,
  AssignTicketResponseDto,
} from './dto';

@Controller('tickets')
@UseInterceptors(ClassSerializerInterceptor)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  /**
   * Create a new refund request ticket
   * POST /tickets/refund
   */
  @Post('refund')
  @HttpCode(HttpStatus.CREATED)
  async createRefundRequest(
    @Body() createRefundRequestDto: CreateRefundRequestDto,
  ): Promise<CreateTicketResponseDto> {
    return this.ticketsService.createRefundRequest(createRefundRequestDto);
  }

  /**
   * List tickets with optional filtering and pagination
   * GET /tickets
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async getTickets(
    @Query() listTicketsDto: ListTicketsDto,
  ): Promise<TicketListResponseDto> {
    return this.ticketsService.getTickets(listTicketsDto);
  }

  /**
   * Health check endpoint for tickets service
   * GET /tickets/health
   */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  async healthCheck(): Promise<{ status: string; timestamp: string }> {
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get detailed ticket information by ID
   * GET /tickets/:id
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getTicketById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TicketResponseDto> {
    return this.ticketsService.getTicketById(id);
  }

  /**
   * Auto-assign ticket based on category
   * Category A -> DOCTOR, Category B -> COMPLAINTS
   * PATCH /tickets/:id/assign
   */
  @Patch(':id/assign')
  @HttpCode(HttpStatus.OK)
  async assignTicket(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AssignTicketResponseDto> {
    return this.ticketsService.assignTicket(id);
  }

  /**
   * Update ticket verdict (doctor or complaints team decision)
   * PATCH /tickets/:id/verdict
   */
  @Patch(':id/verdict')
  @HttpCode(HttpStatus.OK)
  async updateVerdict(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateVerdictDto: UpdateVerdictDto,
  ): Promise<TicketResponseDto> {
    return this.ticketsService.updateVerdict(id, updateVerdictDto);
  }
}

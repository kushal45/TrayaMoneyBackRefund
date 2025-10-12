import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between } from 'typeorm';
import { Ticket } from './entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { EligibilityService } from '../eligibility/eligibility.service';
import { ITicketsService } from './interfaces/tickets-service.interface';
import {
  CreateRefundRequestDto,
  ListTicketsDto,
  UpdateVerdictDto,
  TicketResponseDto,
  TicketListResponseDto,
  TicketSummaryDto,
  CreateTicketResponseDto,
  AssignTicketResponseDto,
} from './dto';
import {
  TicketStatus,
  TicketCategory,
  AssignedTo,
  DoctorVerdict,
  ComplaintsVerdict,
} from '../common/enums';

@Injectable()
export class TicketsService implements ITicketsService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eligibilityService: EligibilityService,
  ) {}

  async createRefundRequest(
    createRefundRequestDto: CreateRefundRequestDto,
  ): Promise<CreateTicketResponseDto> {
    const { userId, source, reason } = createRefundRequestDto;

    // Validate user exists
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    try {
      // Get eligibility assessment to determine category
      const eligibilityAssessment =
        await this.eligibilityService.checkEligibility(userId);

      // Generate unique ticket ID
      const ticketId = await this.generateTicketId();

      // Create ticket
      const ticket = this.ticketRepository.create({
        ticketId,
        userId,
        source,
        reason,
        status: TicketStatus.CREATED,
        category: eligibilityAssessment.category,
        eligibilityDetails: JSON.stringify(eligibilityAssessment),
        estimatedTatHours: this.calculateEstimatedTat(
          eligibilityAssessment.category,
        ),
      });

      const savedTicket = await this.ticketRepository.save(ticket);

      return {
        id: savedTicket.id,
        ticketId: savedTicket.ticketId,
        status: savedTicket.status,
        category: savedTicket.category,
        estimatedTatHours: savedTicket.estimatedTatHours,
        message: `Refund request ticket created successfully. Category: ${savedTicket.category}. Estimated TAT: ${savedTicket.estimatedTatHours} hours.`,
      };
    } catch (error) {
      throw new BadRequestException(
        `Failed to create refund request: ${error.message}`,
      );
    }
  }

  async getTickets(filters: ListTicketsDto): Promise<TicketListResponseDto> {
    const { category, status, assignedTo, page = 1, limit = 10 } = filters;

    const where: FindOptionsWhere<Ticket> = {};
    if (category) where.category = category;
    if (status) where.status = status;
    if (assignedTo) where.assignedTo = assignedTo;

    const [tickets, total] = await this.ticketRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['user'],
    });

    const ticketSummaries: TicketSummaryDto[] = tickets.map((ticket) => ({
      id: ticket.id,
      ticketId: ticket.ticketId,
      userId: ticket.userId,
      status: ticket.status,
      category: ticket.category,
      assignedTo: ticket.assignedTo,
      reason: ticket.reason,
      estimatedTatHours: ticket.estimatedTatHours,
      createdAt: ticket.createdAt,
    }));

    return {
      tickets: ticketSummaries,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getTicketById(id: string): Promise<TicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({
      where: { id },
      relations: ['user', 'communications', 'refundCalculations'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }

    return {
      id: ticket.id,
      ticketId: ticket.ticketId,
      userId: ticket.userId,
      source: ticket.source,
      status: ticket.status,
      category: ticket.category,
      assignedTo: ticket.assignedTo,
      reason: ticket.reason,
      eligibilityDetails: ticket.eligibilityDetails,
      doctorVerdict: ticket.doctorVerdict,
      complaintsVerdict: ticket.complaintsVerdict,
      doctorComments: ticket.doctorComments,
      complaintsComments: ticket.complaintsComments,
      estimatedTatHours: ticket.estimatedTatHours,
      resolvedAt: ticket.resolvedAt,
      approvedRefundAmount: ticket.approvedRefundAmount,
      freeKitsPrescribed: ticket.freeKitsPrescribed,
      requiresBankDetails: ticket.requiresBankDetails,
      rejectionReason: ticket.rejectionReason,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
    };
  }

  async assignTicket(id: string): Promise<AssignTicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({ where: { id } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }

    // Validate current status allows assignment
    if (ticket.status !== TicketStatus.CREATED) {
      throw new BadRequestException(
        `Ticket ${ticket.ticketId} cannot be assigned. Current status: ${ticket.status}`,
      );
    }

    // Auto-assign based on category
    const assignedTo =
      ticket.category === TicketCategory.A
        ? AssignedTo.DOCTOR
        : AssignedTo.COMPLAINTS;

    // Update ticket
    await this.ticketRepository.update(id, {
      assignedTo,
      status: TicketStatus.ASSIGNED,
    });

    const updatedTicket = await this.ticketRepository.findOne({
      where: { id },
    });
    if (!updatedTicket) {
      throw new NotFoundException(`Failed to retrieve updated ticket ${id}`);
    }

    return {
      id: updatedTicket.id,
      ticketId: updatedTicket.ticketId,
      status: updatedTicket.status,
      assignedTo: updatedTicket.assignedTo,
      message: `Ticket ${updatedTicket.ticketId} successfully assigned to ${assignedTo}`,
    };
  }

  async updateVerdict(
    id: string,
    updateVerdictDto: UpdateVerdictDto,
  ): Promise<TicketResponseDto> {
    const ticket = await this.ticketRepository.findOne({ where: { id } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }

    // Validate ticket can receive verdict
    if (
      ticket.status !== TicketStatus.ASSIGNED &&
      ticket.status !== TicketStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(
        `Ticket ${ticket.ticketId} cannot receive verdict. Current status: ${ticket.status}`,
      );
    }

    // Build update object
    const updateData: Partial<Ticket> = {
      status: TicketStatus.IN_PROGRESS,
      ...updateVerdictDto,
    };

    // Handle resolution logic
    if (updateVerdictDto.doctorVerdict || updateVerdictDto.complaintsVerdict) {
      const isApproved =
        updateVerdictDto.doctorVerdict === DoctorVerdict.APPROVED ||
        updateVerdictDto.complaintsVerdict === ComplaintsVerdict.APPROVE_REFUND;

      const isRejected =
        updateVerdictDto.doctorVerdict === DoctorVerdict.REJECTED ||
        updateVerdictDto.complaintsVerdict === ComplaintsVerdict.REJECT;

      if (isApproved) {
        updateData.status = TicketStatus.RESOLVED;
        updateData.resolvedAt = new Date();
        // Set bank details requirement for COD orders if refund approved
        updateData.requiresBankDetails = await this.checkRequiresBankDetails(
          ticket.userId,
        );
      } else if (isRejected) {
        updateData.status = TicketStatus.REJECTED;
        updateData.resolvedAt = new Date();
      }
    }

    // Update ticket
    await this.ticketRepository.update(id, updateData);

    // Return updated ticket details
    return this.getTicketById(id);
  }

  validateStatusTransition(currentStatus: string, newStatus: string): boolean {
    const validTransitions: Record<string, string[]> = {
      [TicketStatus.CREATED]: [TicketStatus.ASSIGNED],
      [TicketStatus.ASSIGNED]: [
        TicketStatus.IN_PROGRESS,
        TicketStatus.REJECTED,
      ],
      [TicketStatus.IN_PROGRESS]: [
        TicketStatus.RESOLVED,
        TicketStatus.REJECTED,
      ],
      [TicketStatus.RESOLVED]: [], // Final state
      [TicketStatus.REJECTED]: [], // Final state
    };

    return validTransitions[currentStatus]?.includes(newStatus) || false;
  }

  async generateTicketId(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const currentMonth = (new Date().getMonth() + 1)
      .toString()
      .padStart(2, '0');

    // Get count of tickets created this month to generate sequence
    const startOfMonth = new Date(currentYear, new Date().getMonth(), 1);
    const endOfMonth = new Date(
      currentYear,
      new Date().getMonth() + 1,
      0,
      23,
      59,
      59,
    );

    const count = await this.ticketRepository.count({
      where: {
        createdAt: Between(startOfMonth, endOfMonth),
      },
    });

    const sequence = (count + 1).toString().padStart(6, '0');
    return `TKT-${currentYear}${currentMonth}-${sequence}`;
  }

  // Private helper methods
  private calculateEstimatedTat(category: TicketCategory): number {
    // Category A (eligible) - faster processing by doctors
    // Category B (ineligible) - longer review by complaints team
    return category === TicketCategory.A ? 24 : 48;
  }

  private async checkRequiresBankDetails(userId: string): Promise<boolean> {
    // This would typically check if the user has COD orders
    // For now, return false as a placeholder - this would integrate with orders/finance module
    return false;
  }
}

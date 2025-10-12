import { Ticket } from '../entities/ticket.entity';
import { CreateRefundRequestDto, ListTicketsDto, UpdateVerdictDto } from '../dto';
import { 
  TicketResponseDto, 
  TicketListResponseDto, 
  CreateTicketResponseDto, 
  AssignTicketResponseDto 
} from '../dto/ticket-response.dto';

export interface ITicketsService {
  /**
   * Creates a new refund request ticket
   * @param createRefundRequestDto The refund request data
   * @returns Created ticket response with category assignment
   */
  createRefundRequest(createRefundRequestDto: CreateRefundRequestDto): Promise<CreateTicketResponseDto>;

  /**
   * Retrieves a list of tickets with optional filtering and pagination
   * @param filters Filter and pagination options
   * @returns Paginated list of tickets
   */
  getTickets(filters: ListTicketsDto): Promise<TicketListResponseDto>;

  /**
   * Retrieves a specific ticket by ID with detailed information
   * @param id Ticket UUID
   * @returns Detailed ticket information including eligibility details
   */
  getTicketById(id: string): Promise<TicketResponseDto>;

  /**
   * Automatically assigns a ticket based on its category
   * Category A -> DOCTOR, Category B -> COMPLAINTS
   * @param id Ticket UUID
   * @returns Assignment result
   */
  assignTicket(id: string): Promise<AssignTicketResponseDto>;

  /**
   * Updates the verdict for a ticket (doctor or complaints team decision)
   * @param id Ticket UUID
   * @param updateVerdictDto Verdict update data
   * @returns Updated ticket information
   */
  updateVerdict(id: string, updateVerdictDto: UpdateVerdictDto): Promise<TicketResponseDto>;

  /**
   * Validates if a ticket status transition is allowed
   * @param currentStatus Current ticket status
   * @param newStatus Desired new status
   * @returns Whether the transition is valid
   */
  validateStatusTransition(currentStatus: string, newStatus: string): boolean;

  /**
   * Generates a unique human-readable ticket ID
   * @returns Formatted ticket ID (e.g., TKT-2024-001234)
   */
  generateTicketId(): Promise<string>;
}
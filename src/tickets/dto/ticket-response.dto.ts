import { TicketStatus, TicketCategory, TicketSource, AssignedTo, DoctorVerdict, ComplaintsVerdict } from '../../common/enums';

export class TicketResponseDto {
  id: string;
  ticketId: string;
  userId: string;
  source: TicketSource;
  status: TicketStatus;
  category: TicketCategory;
  assignedTo?: AssignedTo;
  reason: string;
  eligibilityDetails?: string;
  doctorVerdict?: DoctorVerdict;
  complaintsVerdict?: ComplaintsVerdict;
  doctorComments?: string;
  complaintsComments?: string;
  estimatedTatHours: number;
  resolvedAt?: Date;
  approvedRefundAmount?: number;
  freeKitsPrescribed: number;
  requiresBankDetails: boolean;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class TicketSummaryDto {
  id: string;
  ticketId: string;
  userId: string;
  status: TicketStatus;
  category: TicketCategory;
  assignedTo?: AssignedTo;
  reason: string;
  estimatedTatHours: number;
  createdAt: Date;
}

export class TicketListResponseDto {
  tickets: TicketSummaryDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class CreateTicketResponseDto {
  id: string;
  ticketId: string;
  status: TicketStatus;
  category: TicketCategory;
  estimatedTatHours: number;
  message: string;
}

export class AssignTicketResponseDto {
  id: string;
  ticketId: string;
  status: TicketStatus;
  assignedTo: AssignedTo;
  message: string;
}
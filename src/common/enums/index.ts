export enum TicketStatus {
  CREATED = 'CREATED',
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
}

export enum TicketCategory {
  A = 'A', // Eligible users
  B = 'B', // Ineligible users
}

export enum TicketSource {
  APP = 'APP',
  CRM = 'CRM',
}

export enum AssignedTo {
  DOCTOR = 'DOCTOR',
  COMPLAINTS = 'COMPLAINTS',
  FINANCE = 'FINANCE',
}

export enum OrderStatus {
  PENDING = 'PENDING',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  RETURNED = 'RETURNED',
}

export enum PaymentMethod {
  COD = 'COD',
  PREPAID = 'PREPAID',
}

export enum DoctorVerdict {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXTRA_TREATMENT_NEEDED = 'EXTRA_TREATMENT_NEEDED',
}

export enum ComplaintsVerdict {
  APPROVE_REFUND = 'APPROVE_REFUND',
  REJECT = 'REJECT',
  PROVIDE_FREE_KIT = 'PROVIDE_FREE_KIT',
  SCHEDULE_DOCTOR_CONSULT = 'SCHEDULE_DOCTOR_CONSULT',
}

export enum CommunicationType {
  WHATSAPP = 'WHATSAPP',
  SMS = 'SMS',
  EMAIL = 'EMAIL',
}

export enum WhatsAppTemplateType {
  TICKET_CREATED = 'TICKET_CREATED',
  CALL_REMINDER = 'CALL_REMINDER',
  CALL_MISSED_1 = 'CALL_MISSED_1',
  CALL_MISSED_2 = 'CALL_MISSED_2',
  REFUND_APPROVED = 'REFUND_APPROVED',
  REFUND_REJECTED = 'REFUND_REJECTED',
  BANK_DETAILS_REQUEST = 'BANK_DETAILS_REQUEST',
}

export enum RefundStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  PROCESSED = 'PROCESSED',
  REJECTED = 'REJECTED',
}
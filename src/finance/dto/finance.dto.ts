import { IsOptional, IsNumber, IsString, IsBoolean, ValidateNested, IsEnum, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';
import { RefundStatus } from '../../common/enums';

export class BankDetailsDto {
  @IsString()
  accountNumber: string;

  @IsString()
  ifscCode: string;

  @IsString()
  accountHolderName: string;

  @IsString()
  bankName: string;
}

export class ProcessRefundDto {
  @IsOptional()
  @IsNumber()
  approvedAmount?: number;

  @IsOptional()
  @IsString()
  processingNotes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => BankDetailsDto)
  bankDetails?: BankDetailsDto;

  @IsOptional()
  @IsBoolean()
  skipCommunication?: boolean;
}

export class AssignToFinanceDto {
  @IsNumber()
  approvedAmount: number;

  @IsOptional()
  @IsString()
  processingNotes?: string;
}

export class UndeliveredOrdersDto {
  @IsString()
  ticketId: string;

  @IsBoolean()
  includeUndelivered: boolean;
}

export class RefundCalculationResponseDto {
  id: string;
  ticketId: string;
  totalPaid: number;
  totalPreviousRefunds: number;
  eligibleAmount: number;
  approvedAmount?: number;
  orderBreakdown: any[];
  refundHistory: any[];
  status: RefundStatus;
  hasCodOrders: boolean;
  requiresBankDetails: boolean;
  bankDetails?: string;
  transactionId?: string;
  processingNotes?: string;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class TransactionHistoryResponseDto {
  userId: string;
  orders: {
    orderId: string;
    orderNumber: string;
    amount: number;
    paymentMethod: string;
    status: string;
    orderDate: string;
    deliveredAt?: string;
    productCount: number;
    isValidKit: boolean;
  }[];
  refunds: {
    ticketId: string;
    amount: number;
    status: RefundStatus;
    createdAt: Date;
    processedAt?: Date;
  }[];
  summary: {
    totalOrdered: number;
    totalDelivered: number;
    totalRefunded: number;
    netAmount: number;
    codOrdersCount: number;
    prepaidOrdersCount: number;
  };
}

export class ProcessRefundResponseDto {
  success: boolean;
  message: string;
  refundCalculation: RefundCalculationResponseDto;
  transactionId?: string;
  estimatedProcessingDays?: number;
  nextSteps?: string[];
}

export class RefundProcessingStatusDto {
  ticketId: string;
  status: RefundStatus;
  currentStage: string;
  completedSteps: string[];
  pendingSteps: string[];
  estimatedCompletion?: Date;
  issues?: string[];
}

export class BankDetailsCollectionFormDto {
  ticketId: string;
  userPhone: string;
  formUrl: string;
  expiresAt: Date;
  instructions: string[];
}

export class RefundValidationResponseDto {
  ticketId: string;
  isValid: boolean;
  issues: string[];
  calculation?: {
    id: string;
    eligibleAmount: number;
    approvedAmount?: number;
    status: RefundStatus;
    hasCodOrders: boolean;
    requiresBankDetails: boolean;
  };
}
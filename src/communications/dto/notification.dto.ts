import { IsString, IsPhoneNumber, IsEmail, IsOptional, IsNumber, ValidateNested, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';

export class TicketCreatedCustomerDataDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsPhoneNumber()
  phoneNumber: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  tat?: string;

  @IsOptional()
  @IsString()
  slot?: string;
}

export class RefundApprovedCustomerDataDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsPhoneNumber()
  phoneNumber: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsNumber()
  amount: number;

  @IsString()
  @IsNotEmpty()
  refundMethod: string;

  @IsOptional()
  @IsString()
  trackingId?: string;

  @IsOptional()
  @IsString()
  bankDetailsLink?: string;
}

export class RefundRejectedCustomerDataDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsPhoneNumber()
  phoneNumber: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class TicketCreatedNotificationDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @ValidateNested()
  @Type(() => TicketCreatedCustomerDataDto)
  @IsNotEmpty()
  customerData: TicketCreatedCustomerDataDto;
}

export class RefundApprovedNotificationDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @ValidateNested()
  @Type(() => RefundApprovedCustomerDataDto)
  @IsNotEmpty()
  customerData: RefundApprovedCustomerDataDto;
}

export class RefundRejectedNotificationDto {
  @IsString()
  @IsNotEmpty()
  ticketId: string;

  @ValidateNested()
  @Type(() => RefundRejectedCustomerDataDto)
  @IsNotEmpty()
  customerData: RefundRejectedCustomerDataDto;
}

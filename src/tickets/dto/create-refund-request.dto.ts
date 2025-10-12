import { IsString, IsEnum, IsNotEmpty, MinLength, MaxLength, IsUUID } from 'class-validator';
import { TicketSource } from '../../common/enums';

export class CreateRefundRequestDto {
  @IsUUID(4, { message: 'User ID must be a valid UUID' })
  @IsNotEmpty({ message: 'User ID is required' })
  userId: string;

  @IsEnum(TicketSource, { message: 'Source must be either APP or CRM' })
  source: TicketSource;

  @IsString({ message: 'Reason must be a string' })
  @IsNotEmpty({ message: 'Reason is required' })
  @MinLength(10, { message: 'Reason must be at least 10 characters long' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  reason: string;
}
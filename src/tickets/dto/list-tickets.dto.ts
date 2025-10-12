import { IsEnum, IsOptional, IsInt, Min, Max } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { TicketCategory, TicketStatus, AssignedTo } from '../../common/enums';

export class ListTicketsDto {
  @IsOptional()
  @IsEnum(TicketCategory, { message: 'Category must be either A or B' })
  category?: TicketCategory;

  @IsOptional()
  @IsEnum(TicketStatus, { message: 'Invalid ticket status' })
  status?: TicketStatus;

  @IsOptional()
  @IsEnum(AssignedTo, { message: 'Invalid assigned to value' })
  assignedTo?: AssignedTo;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Page must be an integer' })
  @Min(1, { message: 'Page must be at least 1' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limit must be an integer' })
  @Min(1, { message: 'Limit must be at least 1' })
  @Max(100, { message: 'Limit cannot exceed 100' })
  limit?: number = 10;
}

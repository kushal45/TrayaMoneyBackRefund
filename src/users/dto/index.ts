import { IsEmail, IsOptional, IsString, IsInt, IsBoolean, IsDateString, IsDecimal, Min, Max } from 'class-validator';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  phone: string;

  @IsDateString()
  treatmentStartDate: string;

  @IsInt()
  @Min(5)
  @Max(12)
  treatmentPeriodMonths: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalCoachCalls?: number;

  @IsOptional()
  @IsBoolean()
  hasPreviousRefund?: boolean;

  @IsOptional()
  @IsDateString()
  lastRefundDate?: string;

  @IsOptional()
  @IsDecimal()
  totalRefundReceived?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsDateString()
  treatmentStartDate?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(12)
  treatmentPeriodMonths?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalCoachCalls?: number;

  @IsOptional()
  @IsBoolean()
  hasPreviousRefund?: boolean;

  @IsOptional()
  @IsDateString()
  lastRefundDate?: string;

  @IsOptional()
  @IsDecimal()
  totalRefundReceived?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UserResponseDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  treatmentStartDate: Date;
  treatmentPeriodMonths: number;
  totalCoachCalls: number;
  hasPreviousRefund: boolean;
  lastRefundDate?: Date;
  totalRefundReceived: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class UserListResponseDto {
  users: UserResponseDto[];
  total: number;
  page: number;
  limit: number;
}
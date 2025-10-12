import { IsEnum, IsOptional, IsString, IsDecimal, IsInt, Min, Max, MaxLength } from 'class-validator';
import { DoctorVerdict, ComplaintsVerdict } from '../../common/enums';
import { Type } from 'class-transformer';

export class UpdateVerdictDto {
  @IsOptional()
  @IsEnum(DoctorVerdict, { message: 'Invalid doctor verdict' })
  doctorVerdict?: DoctorVerdict;

  @IsOptional()
  @IsEnum(ComplaintsVerdict, { message: 'Invalid complaints verdict' })
  complaintsVerdict?: ComplaintsVerdict;

  @IsOptional()
  @IsString({ message: 'Doctor comments must be a string' })
  @MaxLength(1000, { message: 'Doctor comments must not exceed 1000 characters' })
  doctorComments?: string;

  @IsOptional()
  @IsString({ message: 'Complaints comments must be a string' })
  @MaxLength(1000, { message: 'Complaints comments must not exceed 1000 characters' })
  complaintsComments?: string;

  @IsOptional()
  @Type(() => Number)
  @IsDecimal({ decimal_digits: '2' }, { message: 'Approved refund amount must be a decimal with up to 2 decimal places' })
  @Min(0, { message: 'Approved refund amount must be positive' })
  approvedRefundAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Free kits prescribed must be an integer' })
  @Min(0, { message: 'Free kits prescribed must be non-negative' })
  @Max(5, { message: 'Free kits prescribed cannot exceed 5' })
  freeKitsPrescribed?: number;

  @IsOptional()
  @IsString({ message: 'Rejection reason must be a string' })
  @MaxLength(500, { message: 'Rejection reason must not exceed 500 characters' })
  rejectionReason?: string;

  @IsOptional()
  @IsString({ message: 'Updated by must be a string' })
  @MaxLength(50, { message: 'Updated by must not exceed 50 characters' })
  updatedBy?: string;
}

import { IsOptional, IsString, IsEnum, IsDateString, IsInt, Min, Max } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { CommunicationType, WhatsAppTemplateType } from '../../common/enums';

export class GetCommunicationsDto {
  @IsOptional()
  @IsString()
  ticketId?: string;

  @IsOptional()
  @IsEnum(CommunicationType)
  type?: CommunicationType;

  @IsOptional()
  @IsEnum(WhatsAppTemplateType)
  templateType?: WhatsAppTemplateType;

  @IsOptional()
  @IsString()
  recipient?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsDateString()
  startDate?: Date;

  @IsOptional()
  @IsDateString()
  endDate?: Date;

  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => {
    const num = parseInt(value);
    return isNaN(num) || num < 1 ? 1 : num;
  })
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Transform(({ value }) => {
    const num = parseInt(value);
    return isNaN(num) || num < 1 ? 10 : Math.min(num, 100);
  })
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

export class CommunicationResponseDto {
  success: boolean;
  data: any;
  message: string;
  timestamp: string;
  ticketId?: string;
  communicationId?: string;
}

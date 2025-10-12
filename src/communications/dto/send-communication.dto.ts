import { IsString, IsEnum, IsOptional, IsObject, IsPhoneNumber, IsEmail } from 'class-validator';
import { CommunicationType, WhatsAppTemplateType } from '../../common/enums';

export class SendCommunicationDto {
  @IsString()
  ticketId: string;

  @IsEnum(CommunicationType)
  type: CommunicationType;

  @IsString()
  recipient: string; // Phone number or email

  @IsOptional()
  @IsEnum(WhatsAppTemplateType)
  templateType?: WhatsAppTemplateType;

  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsObject()
  templateData?: any;
}

export class SendWhatsAppDto {
  @IsString()
  ticketId: string;

  @IsPhoneNumber()
  phoneNumber: string;

  @IsEnum(WhatsAppTemplateType)
  templateType: WhatsAppTemplateType;

  @IsObject()
  templateData: any;
}

export class SendSMSDto {
  @IsString()
  ticketId: string;

  @IsPhoneNumber()
  phoneNumber: string;

  @IsString()
  message: string;
}

export class SendEmailDto {
  @IsString()
  ticketId: string;

  @IsEmail()
  email: string;

  @IsString()
  subject: string;

  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  htmlContent?: string;
}
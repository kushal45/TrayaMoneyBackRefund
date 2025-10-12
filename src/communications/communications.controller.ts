import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { CommunicationsService } from './communications.service';
import { CommunicationResponseDto, GetCommunicationsDto } from './dto/communication-query.dto';
import {
  TicketCreatedNotificationDto,
  RefundApprovedNotificationDto,
  RefundRejectedNotificationDto,
} from './dto/notification.dto';

@Controller('communications')
export class CommunicationsController {
  constructor(private readonly communicationsService: CommunicationsService) {}

  @Get()
  async getCommunications(
    @Query() query: GetCommunicationsDto,
  ): Promise<CommunicationResponseDto> {
    try {
      const { page = 1, limit = 10, ticketId, type, ...otherFilters } = query;

      const filters = {
        ticketId,
        type: type as any,
        ...otherFilters,
      };

      const result = await this.communicationsService.getCommunications(
        filters,
        page,
        limit,
      );

      return {
        success: true,
        data: result,
        message: `Retrieved ${result.total} communications`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving communications',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('ticket/:ticketId')
  async getCommunicationsByTicket(
    @Param('ticketId') ticketId: string,
  ): Promise<CommunicationResponseDto> {
    try {
      const communications =
        await this.communicationsService.getCommunicationsByTicket(ticketId);

      return {
        success: true,
        data: communications,
        message: `Retrieved ${communications.length} communications for ticket ${ticketId}`,
        timestamp: new Date().toISOString(),
        ticketId,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving communications for ticket',
          error: error.message,
          timestamp: new Date().toISOString(),
          ticketId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':id')
  async getCommunicationById(
    @Param('id') id: string,
  ): Promise<CommunicationResponseDto> {
    try {
      const communication =
        await this.communicationsService.getCommunicationById(id);

      return {
        success: true,
        data: communication,
        message: 'Communication retrieved successfully',
        timestamp: new Date().toISOString(),
        communicationId: id,
        ticketId: communication.ticketId,
      };
    } catch (error) {
      const statusCode =
        error.status === 404
          ? HttpStatus.NOT_FOUND
          : HttpStatus.INTERNAL_SERVER_ERROR;
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error retrieving communication',
          error: error.message,
          timestamp: new Date().toISOString(),
          communicationId: id,
        },
        statusCode,
      );
    }
  }

  @Post('notifications/ticket-created')
  async sendTicketCreatedNotifications(
    @Body() body: TicketCreatedNotificationDto,
  ): Promise<CommunicationResponseDto> {
    try {
      const result =
        await this.communicationsService.sendTicketCreatedNotifications(
          body.ticketId,
          body.customerData,
        );

      const successCount = Object.values(result).filter(
        (r) => r?.success,
      ).length;
      const totalCount = Object.values(result).filter(
        (r) => r !== undefined,
      ).length;

      throw new HttpException(
        {
          success: successCount > 0,
          data: result,
          message: `${successCount}/${totalCount} notifications sent successfully`,
          timestamp: new Date().toISOString(),
          ticketId: body.ticketId,
        },
        HttpStatus.CREATED,
      );
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }
      
      if (error.name === 'ValidationError' || error.status === HttpStatus.BAD_REQUEST) {
        throw new HttpException(
          {
            success: false,
            message: 'Bad Request',
            error: error.message,
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      throw new HttpException(
        {
          success: false,
          message: 'Error sending ticket created notifications',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('notifications/refund-approved')
  async sendRefundApprovedNotifications(
    @Body() body: RefundApprovedNotificationDto,
  ): Promise<CommunicationResponseDto> {
    try {
      const result =
        await this.communicationsService.sendRefundApprovedNotifications(
          body.ticketId,
          body.customerData,
        );

      const successCount = Object.values(result).filter(
        (r) => r?.success,
      ).length;
      const totalCount = Object.values(result).filter(
        (r) => r !== undefined,
      ).length;

      throw new HttpException(
        {
          success: successCount > 0,
          data: result,
          message: `${successCount}/${totalCount} refund approval notifications sent successfully`,
          timestamp: new Date().toISOString(),
          ticketId: body.ticketId,
        },
        HttpStatus.CREATED,
      );
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }
      
      if (error.name === 'ValidationError' || error.status === HttpStatus.BAD_REQUEST) {
        throw new HttpException(
          {
            success: false,
            message: 'Bad Request',
            error: error.message,
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      throw new HttpException(
        {
          success: false,
          message: 'Error sending refund approval notifications',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('notifications/refund-rejected')
  async sendRefundRejectedNotifications(
    @Body() body: RefundRejectedNotificationDto,
  ): Promise<CommunicationResponseDto> {
    try {
      const result =
        await this.communicationsService.sendRefundRejectedNotifications(
          body.ticketId,
          body.customerData,
        );

      const successCount = Object.values(result).filter(
        (r) => r?.success,
      ).length;
      const totalCount = Object.values(result).filter(
        (r) => r !== undefined,
      ).length;

      throw new HttpException(
        {
          success: successCount > 0,
          data: result,
          message: `${successCount}/${totalCount} refund rejection notifications sent successfully`,
          timestamp: new Date().toISOString(),
          ticketId: body.ticketId,
        },
        HttpStatus.CREATED,
      );
    } catch (error) {
      if (error.status === HttpStatus.CREATED) {
        throw error;
      }
      
      if (error.name === 'ValidationError' || error.status === HttpStatus.BAD_REQUEST) {
        throw new HttpException(
          {
            success: false,
            message: 'Bad Request',
            error: error.message,
            timestamp: new Date().toISOString(),
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      throw new HttpException(
        {
          success: false,
          message: 'Error sending refund rejection notifications',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('templates/info')
  async getTemplateInfo(): Promise<CommunicationResponseDto> {
    try {
      const data = {
        whatsappTemplates:
          this.communicationsService.getWhatsAppTemplateTypes(),
        smsTemplates: this.communicationsService.getSMSTemplateTypes(),
        emailTemplates: this.communicationsService.getEmailTemplateTypes(),
      };

      return {
        success: true,
        data,
        message: 'Template information retrieved successfully',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Error retrieving template information',
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}

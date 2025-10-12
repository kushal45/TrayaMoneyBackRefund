import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CommunicationsService } from './communications.service';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';
import { WhatsAppTemplatesService } from './templates/whatsapp-templates.service';
import { SMSService, SMSTemplateType } from './templates/sms.service';
import { EmailService, EmailTemplateType } from './templates/email.service';
import { CommunicationType, WhatsAppTemplateType } from '../common/enums';

describe('CommunicationsService', () => {
  let service: CommunicationsService;
  let communicationLogRepository: jest.Mocked<Repository<CommunicationLog>>;
  let whatsAppTemplatesService: jest.Mocked<WhatsAppTemplatesService>;
  let smsService: jest.Mocked<SMSService>;
  let emailService: jest.Mocked<EmailService>;

  const mockCommunicationLog = {
    id: 'comm-1',
    ticketId: 'ticket-1',
    type: CommunicationType.WHATSAPP,
    recipient: '+919876543210',
    templateType: WhatsAppTemplateType.TICKET_CREATED,
    message: 'Test message',
    templateData: { name: 'John', ticketId: 'ticket-1' },
    status: 'SENT',
    sentAt: new Date(),
    createdAt: new Date(),
  };

  beforeEach(async () => {
    const mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      findAndCount: jest.fn(),
    };

    const mockWhatsAppService = {
      validateTemplateData: jest.fn(),
      getTemplate: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const mockSMSService = {
      sendTemplatedSMS: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const mockEmailService = {
      validateEmail: jest.fn(),
      sendTemplatedEmail: jest.fn(),
      getAllTemplateTypes: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunicationsService,
        {
          provide: getRepositoryToken(CommunicationLog),
          useValue: mockRepository,
        },
        {
          provide: WhatsAppTemplatesService,
          useValue: mockWhatsAppService,
        },
        {
          provide: SMSService,
          useValue: mockSMSService,
        },
        {
          provide: EmailService,
          useValue: mockEmailService,
        },
      ],
    }).compile();

    service = module.get<CommunicationsService>(CommunicationsService);
    communicationLogRepository = module.get(getRepositoryToken(CommunicationLog));
    whatsAppTemplatesService = module.get(WhatsAppTemplatesService);
    smsService = module.get(SMSService);
    emailService = module.get(EmailService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendWhatsAppMessage', () => {
    const whatsAppParams = {
      ticketId: 'ticket-1',
      phoneNumber: '+919876543210',
      templateType: WhatsAppTemplateType.TICKET_CREATED,
      templateData: { name: 'John', ticketId: 'ticket-1' },
    };

    it('should send WhatsApp message successfully', async () => {
      // Arrange
      whatsAppTemplatesService.validateTemplateData.mockReturnValue(true);
      whatsAppTemplatesService.getTemplate.mockReturnValue('Generated message');
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendWhatsAppMessage(whatsAppParams);

      // Assert
      expect(result.success).toBe(true);
      expect(result.messageId).toMatch(/^WA_/);
      expect(result.communicationLogId).toBe(mockCommunicationLog.id);
      expect(whatsAppTemplatesService.validateTemplateData).toHaveBeenCalledWith(
        WhatsAppTemplateType.TICKET_CREATED,
        whatsAppParams.templateData,
      );
      expect(whatsAppTemplatesService.getTemplate).toHaveBeenCalledWith(
        WhatsAppTemplateType.TICKET_CREATED,
        whatsAppParams.templateData,
      );
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });

    it('should handle validation failure', async () => {
      // Arrange
      whatsAppTemplatesService.validateTemplateData.mockReturnValue(false);
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendWhatsAppMessage(whatsAppParams);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid template data for WhatsApp message');
      expect(communicationLogRepository.save).toHaveBeenCalled(); // Error log should be created
    });

    it('should handle template generation error', async () => {
      // Arrange
      whatsAppTemplatesService.validateTemplateData.mockReturnValue(true);
      whatsAppTemplatesService.getTemplate.mockImplementation(() => {
        throw new Error('Template not found');
      });
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendWhatsAppMessage(whatsAppParams);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Template not found');
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });
  });

  describe('sendSMSMessage', () => {
    const smsParams = {
      ticketId: 'ticket-1',
      phoneNumber: '+919876543210',
      templateType: SMSTemplateType.TICKET_CONFIRMATION,
      templateData: { name: 'John', ticketId: 'ticket-1' },
    };

    it('should send SMS message successfully', async () => {
      // Arrange
      const smsResult = {
        success: true,
        messageId: 'SMS_123',
        timestamp: new Date(),
        message: 'SMS sent successfully',
      };
      smsService.sendTemplatedSMS.mockResolvedValue(smsResult);
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendSMSMessage(smsParams);

      // Assert
      expect(result.success).toBe(true);
      expect(result.messageId).toBe('SMS_123');
      expect(result.communicationLogId).toBe(mockCommunicationLog.id);
      expect(smsService.sendTemplatedSMS).toHaveBeenCalledWith(
        smsParams.phoneNumber,
        smsParams.templateType,
        smsParams.templateData,
        smsParams.ticketId,
      );
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });

    it('should handle SMS sending failure', async () => {
      // Arrange
      const smsResult = {
        success: false,
        messageId: 'SMS_FAIL_123',
        timestamp: new Date(),
        message: 'Failed message',
        error: 'Network timeout',
      };
      smsService.sendTemplatedSMS.mockResolvedValue(smsResult);
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendSMSMessage(smsParams);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Network timeout');
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });
  });

  describe('sendEmailMessage', () => {
    const emailParams = {
      ticketId: 'ticket-1',
      email: 'john@example.com',
      templateType: EmailTemplateType.TICKET_CONFIRMATION,
      templateData: { name: 'John', ticketId: 'ticket-1' },
    };

    it('should send email message successfully', async () => {
      // Arrange
      const emailResult = {
        success: true,
        messageId: 'EMAIL_123',
        timestamp: new Date(),
        subject: 'Ticket Confirmation',
      };
      emailService.validateEmail.mockReturnValue(true);
      emailService.sendTemplatedEmail.mockResolvedValue(emailResult);
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendEmailMessage(emailParams);

      // Assert
      expect(result.success).toBe(true);
      expect(result.messageId).toBe('EMAIL_123');
      expect(result.communicationLogId).toBe(mockCommunicationLog.id);
      expect(emailService.validateEmail).toHaveBeenCalledWith(emailParams.email);
      expect(emailService.sendTemplatedEmail).toHaveBeenCalledWith(
        emailParams.email,
        emailParams.templateType,
        emailParams.templateData,
        emailParams.ticketId,
      );
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });

    it('should handle invalid email', async () => {
      // Arrange
      emailService.validateEmail.mockReturnValue(false);

      // Act
      const result = await service.sendEmailMessage(emailParams);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid email address');
    });
  });

  describe('sendTicketCreatedNotifications', () => {
    const customerData = {
      name: 'John Doe',
      phoneNumber: '+919876543210',
      email: 'john@example.com',
      tat: '24 hours',
      slot: '10:00 AM',
    };

    it('should send all notifications successfully', async () => {
      // Arrange
      const successResult = {
        success: true,
        messageId: 'MSG_123',
        communicationLogId: 'comm-1',
        timestamp: new Date(),
      };

      whatsAppTemplatesService.validateTemplateData.mockReturnValue(true);
      whatsAppTemplatesService.getTemplate.mockReturnValue('WhatsApp message');
      smsService.sendTemplatedSMS.mockResolvedValue({
        success: true,
        messageId: 'SMS_123',
        timestamp: new Date(),
        message: 'SMS message',
      });
      emailService.validateEmail.mockReturnValue(true);
      emailService.sendTemplatedEmail.mockResolvedValue({
        success: true,
        messageId: 'EMAIL_123',
        timestamp: new Date(),
        subject: 'Email subject',
      });
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendTicketCreatedNotifications('ticket-1', customerData);

      // Assert
      expect(result.whatsapp.success).toBe(true);
      expect(result.sms.success).toBe(true);
      expect(result.email?.success).toBe(true);
    });

    it('should handle partial failures', async () => {
      // Arrange
      whatsAppTemplatesService.validateTemplateData.mockReturnValue(true);
      whatsAppTemplatesService.getTemplate.mockReturnValue('WhatsApp message');
      smsService.sendTemplatedSMS.mockResolvedValue({
        success: false,
        messageId: 'SMS_FAIL_123',
        timestamp: new Date(),
        message: 'Failed SMS',
        error: 'Network error',
      });
      emailService.validateEmail.mockReturnValue(true);
      emailService.sendTemplatedEmail.mockResolvedValue({
        success: true,
        messageId: 'EMAIL_123',
        timestamp: new Date(),
        subject: 'Email subject',
      });
      communicationLogRepository.create.mockReturnValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.sendTicketCreatedNotifications('ticket-1', customerData);

      // Assert
      expect(result.whatsapp.success).toBe(true);
      expect(result.sms.success).toBe(false);
      expect(result.email?.success).toBe(true);
    });
  });

  describe('getCommunications', () => {
    it('should retrieve communications with filters', async () => {
      // Arrange
      const communications = [mockCommunicationLog];
      communicationLogRepository.findAndCount.mockResolvedValue([communications, 1]);

      // Act
      const result = await service.getCommunications({ ticketId: 'ticket-1' }, 1, 10);

      // Assert
      expect(result.communications).toEqual(communications);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(1);
      expect(communicationLogRepository.findAndCount).toHaveBeenCalledWith({
        where: { ticketId: 'ticket-1' },
        order: { createdAt: 'DESC' },
        take: 10,
        skip: 0,
        relations: ['ticket'],
      });
    });

    it('should handle empty filters', async () => {
      // Arrange
      communicationLogRepository.findAndCount.mockResolvedValue([[], 0]);

      // Act
      const result = await service.getCommunications({}, 1, 10);

      // Assert
      expect(result.communications).toEqual([]);
      expect(result.total).toBe(0);
      expect(communicationLogRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        take: 10,
        skip: 0,
        relations: ['ticket'],
      });
    });
  });

  describe('getCommunicationsByTicket', () => {
    it('should retrieve communications for a specific ticket', async () => {
      // Arrange
      const communications = [mockCommunicationLog];
      communicationLogRepository.find.mockResolvedValue(communications);

      // Act
      const result = await service.getCommunicationsByTicket('ticket-1');

      // Assert
      expect(result).toEqual(communications);
      expect(communicationLogRepository.find).toHaveBeenCalledWith({
        where: { ticketId: 'ticket-1' },
        order: { createdAt: 'ASC' },
      });
    });
  });

  describe('getCommunicationById', () => {
    it('should retrieve communication by ID', async () => {
      // Arrange
      communicationLogRepository.findOne.mockResolvedValue(mockCommunicationLog as any);

      // Act
      const result = await service.getCommunicationById('comm-1');

      // Assert
      expect(result).toEqual(mockCommunicationLog);
      expect(communicationLogRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'comm-1' },
        relations: ['ticket'],
      });
    });

    it('should throw NotFoundException when communication not found', async () => {
      // Arrange
      communicationLogRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.getCommunicationById('nonexistent')).rejects.toThrow(
        'Communication with ID nonexistent not found',
      );
    });
  });

  describe('updateCommunicationStatus', () => {
    it('should update communication status successfully', async () => {
      // Arrange
      const updatedCommunication = { ...mockCommunicationLog, status: 'DELIVERED' };
      communicationLogRepository.findOne.mockResolvedValue(mockCommunicationLog as any);
      communicationLogRepository.save.mockResolvedValue(updatedCommunication as any);

      // Act
      const result = await service.updateCommunicationStatus('comm-1', 'DELIVERED');

      // Assert
      expect(result.status).toBe('DELIVERED');
      expect(communicationLogRepository.save).toHaveBeenCalled();
    });
  });

  describe('Template Methods', () => {
    it('should return WhatsApp template types', () => {
      // Arrange
      const templates = [WhatsAppTemplateType.TICKET_CREATED, WhatsAppTemplateType.REFUND_APPROVED];
      whatsAppTemplatesService.getAllTemplateTypes.mockReturnValue(templates);

      // Act
      const result = service.getWhatsAppTemplateTypes();

      // Assert
      expect(result).toEqual(templates);
      expect(whatsAppTemplatesService.getAllTemplateTypes).toHaveBeenCalled();
    });

    it('should return SMS template types', () => {
      // Arrange
      const templates = [SMSTemplateType.TICKET_CONFIRMATION, SMSTemplateType.REFUND_APPROVED];
      smsService.getAllTemplateTypes.mockReturnValue(templates);

      // Act
      const result = service.getSMSTemplateTypes();

      // Assert
      expect(result).toEqual(templates);
      expect(smsService.getAllTemplateTypes).toHaveBeenCalled();
    });

    it('should return Email template types', () => {
      // Arrange
      const templates = [EmailTemplateType.TICKET_CONFIRMATION, EmailTemplateType.REFUND_APPROVED];
      emailService.getAllTemplateTypes.mockReturnValue(templates);

      // Act
      const result = service.getEmailTemplateTypes();

      // Assert
      expect(result).toEqual(templates);
      expect(emailService.getAllTemplateTypes).toHaveBeenCalled();
    });
  });
});
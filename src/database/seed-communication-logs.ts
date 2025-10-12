import { Repository } from 'typeorm';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';
import { CommunicationType, WhatsAppTemplateType } from '../common/enums';

// Example ticket/user IDs for demo data (replace with actual seeded IDs if needed)
const DEMO_TICKET_IDS = ['ticket-1', 'ticket-2', 'ticket-3', 'ticket-4'];
const DEMO_RECIPIENTS = [
  '9876543210', // Arjun
  '9876543211', // Priya
  '9876543212', // Rohit
  '9876543213', // Anaya
];

export async function seedCommunicationLogs(
  repo: Repository<CommunicationLog>,
) {
  const logs: Partial<CommunicationLog>[] = [
    // WhatsApp: Ticket Created
    {
      ticketId: DEMO_TICKET_IDS[0],
      type: CommunicationType.WHATSAPP,
      recipient: DEMO_RECIPIENTS[0],
      templateType: WhatsAppTemplateType.TICKET_CREATED,
      message:
        'Hi Arjun, We have logged ticket ticket-1 for your Money Back request. Doctor assigned. TAT: 48h. Slot: 2025-10-13 10:00AM',
      templateData: {
        name: 'Arjun',
        ticketId: 'ticket-1',
        tat: '48h',
        slot: '2025-10-13 10:00AM',
      },
      status: 'SENT',
      sentAt: new Date(),
    },
    // WhatsApp: Refund Approved
    {
      ticketId: DEMO_TICKET_IDS[1],
      type: CommunicationType.WHATSAPP,
      recipient: DEMO_RECIPIENTS[1],
      templateType: WhatsAppTemplateType.REFUND_APPROVED,
      message:
        'Good news! Your refund of ₹15000 for ticket ticket-2 has been approved',
      templateData: { amount: 15000, ticketId: 'ticket-2' },
      status: 'DELIVERED',
      sentAt: new Date(),
      deliveredAt: new Date(),
    },
    // WhatsApp: Refund Rejected
    {
      ticketId: DEMO_TICKET_IDS[2],
      type: CommunicationType.WHATSAPP,
      recipient: DEMO_RECIPIENTS[2],
      templateType: WhatsAppTemplateType.REFUND_REJECTED,
      message:
        'Your refund request ticket-3 has been reviewed. Reason: Insufficient coach calls',
      templateData: {
        ticketId: 'ticket-3',
        reason: 'Insufficient coach calls',
      },
      status: 'SENT',
      sentAt: new Date(),
    },
    // WhatsApp: Bank Details Request
    {
      ticketId: DEMO_TICKET_IDS[3],
      type: CommunicationType.WHATSAPP,
      recipient: DEMO_RECIPIENTS[3],
      templateType: WhatsAppTemplateType.BANK_DETAILS_REQUEST,
      message:
        'Hi Anaya! Your refund for ticket ticket-4 is approved. Please share your bank details to process ₹12000',
      templateData: { name: 'Anaya', ticketId: 'ticket-4', amount: 12000 },
      status: 'SENT',
      sentAt: new Date(),
    },
    // SMS: Call Reminder
    {
      ticketId: DEMO_TICKET_IDS[0],
      type: CommunicationType.SMS,
      recipient: DEMO_RECIPIENTS[0],
      message:
        'Greetings from Traya! You will receive a call from our doctor in 30 minutes for ticket ticket-1',
      status: 'SENT',
      sentAt: new Date(),
    },
    // Email: Refund Approved
    {
      ticketId: DEMO_TICKET_IDS[1],
      type: CommunicationType.EMAIL,
      recipient: 'priya.patel@email.com',
      message: 'Refund Approved - Ticket ticket-2',
      status: 'DELIVERED',
      sentAt: new Date(),
      deliveredAt: new Date(),
    },
    // Email: Refund Rejected
    {
      ticketId: DEMO_TICKET_IDS[2],
      type: CommunicationType.EMAIL,
      recipient: 'rohit.kumar@email.com',
      message: 'Refund Request Update - Ticket ticket-3',
      status: 'SENT',
      sentAt: new Date(),
    },
  ];

  for (const log of logs) {
    await repo.save(repo.create(log));
  }

  console.log('✅ Seeded communication_logs table with demo data');
}

// To run: import and call seedCommunicationLogs() in your main seed script or CLI

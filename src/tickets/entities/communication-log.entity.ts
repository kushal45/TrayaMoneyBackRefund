import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Ticket } from './ticket.entity';
import { CommunicationType, WhatsAppTemplateType } from '../../common/enums';

@Entity('communication_logs')
export class CommunicationLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  ticketId: string;

  @Column({ type: 'enum', enum: CommunicationType })
  type: CommunicationType;

  @Column({ length: 15 })
  recipient: string; // Phone number or email

  @Column({ type: 'enum', enum: WhatsAppTemplateType, nullable: true })
  templateType: WhatsAppTemplateType;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'json', nullable: true })
  templateData: any; // Data used to populate template

  @Column({ length: 20, default: 'SENT' })
  status: string; // SENT, DELIVERED, FAILED, READ

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'text', nullable: true })
  externalMessageId: string; // ID from external service (WhatsApp, SMS, etc.)

  // Relationships
  @ManyToOne(() => Ticket, (ticket) => ticket.communications)
  @JoinColumn({ name: 'ticketId' })
  ticket: Ticket;

  @CreateDateColumn()
  createdAt: Date;
}

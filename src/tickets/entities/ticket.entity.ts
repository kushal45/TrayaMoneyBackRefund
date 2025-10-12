import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { CommunicationLog } from './communication-log.entity';
import { RefundCalculation } from './refund-calculation.entity';
import {
  TicketStatus,
  TicketCategory,
  TicketSource,
  AssignedTo,
  DoctorVerdict,
  ComplaintsVerdict,
} from '../../common/enums';

@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50, unique: true })
  ticketId: string; // Human-readable ticket ID

  @Column()
  userId: string;

  @Column({ type: 'enum', enum: TicketSource })
  source: TicketSource;

  @Column({ type: 'enum', enum: TicketStatus, default: TicketStatus.CREATED })
  status: TicketStatus;

  @Column({ type: 'enum', enum: TicketCategory })
  category: TicketCategory;

  @Column({ type: 'enum', enum: AssignedTo, nullable: true })
  assignedTo: AssignedTo;

  @Column({ length: 500 })
  reason: string; // User's reason for refund request

  @Column({ type: 'text', nullable: true })
  eligibilityDetails: string; // JSON string of eligibility check results

  @Column({ type: 'enum', enum: DoctorVerdict, nullable: true })
  doctorVerdict: DoctorVerdict;

  @Column({ type: 'enum', enum: ComplaintsVerdict, nullable: true })
  complaintsVerdict: ComplaintsVerdict;

  @Column({ type: 'text', nullable: true })
  doctorComments: string;

  @Column({ type: 'text', nullable: true })
  complaintsComments: string;

  @Column({ type: 'int', default: 48 })
  estimatedTatHours: number;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  approvedRefundAmount: number;

  @Column({ type: 'int', default: 0 })
  freeKitsPrescribed: number;

  @Column({ type: 'boolean', default: false })
  requiresBankDetails: boolean;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  // Relationships
  @ManyToOne(() => User, (user) => user.tickets)
  @JoinColumn({ name: 'userId' })
  user: User;

  @OneToMany(
    () => CommunicationLog,
    (communicationLog) => communicationLog.ticket,
    { cascade: true },
  )
  communications: CommunicationLog[];

  @OneToMany(
    () => RefundCalculation,
    (refundCalculation) => refundCalculation.ticket,
    { cascade: true },
  )
  refundCalculations: RefundCalculation[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

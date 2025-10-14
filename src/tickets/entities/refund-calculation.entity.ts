import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Ticket } from './ticket.entity';
import { RefundStatus } from '../../common/enums';
import { ColumnNumericTransformer } from 'src/common/transformers/numeric.transformer';

@Entity('refund_calculations')
export class RefundCalculation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  ticketId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  totalPaid: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalPreviousRefunds: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: new ColumnNumericTransformer(),
  })
  eligibleAmount: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: new ColumnNumericTransformer(),
  })
  approvedAmount: number;

  @Column({ type: 'json' })
  orderBreakdown: any; // JSON array of orders included in calculation

  @Column({ type: 'json', nullable: true })
  refundHistory: any; // JSON array of previous refunds

  @Column({ type: 'enum', enum: RefundStatus, default: RefundStatus.PENDING })
  status: RefundStatus;

  @Column({ type: 'boolean', default: false })
  hasCodOrders: boolean;

  @Column({ type: 'boolean', default: false })
  requiresBankDetails: boolean;

  @Column({ type: 'text', nullable: true })
  bankDetails: string; // JSON string of bank account details

  @Column({ type: 'text', nullable: true })
  transactionId: string; // External payment gateway transaction ID

  @Column({ type: 'text', nullable: true })
  processingNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  processedAt: Date;

  // Relationships
  @ManyToOne(() => Ticket, (ticket) => ticket.refundCalculations)
  @JoinColumn({ name: 'ticketId' })
  ticket: Ticket;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

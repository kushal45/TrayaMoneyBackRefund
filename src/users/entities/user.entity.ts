import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { Order } from '../../orders/entities/order.entity';
import { CoachCall } from './coach-call.entity';
import { Ticket } from '../../tickets/entities/ticket.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ unique: true, length: 100 })
  email: string;

  @Column({ length: 15 })
  phone: string;

  @Column({ type: 'date' })
  treatmentStartDate: Date;

  @Column({ type: 'int', default: 5 })
  treatmentPeriodMonths: number; // 5, 8, or 12 months

  @Column({ type: 'int', default: 0 })
  totalCoachCalls: number;

  @Column({ type: 'boolean', default: false })
  hasPreviousRefund: boolean;

  @Column({ type: 'date', nullable: true })
  lastRefundDate: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalRefundReceived: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  // Relationships
  @OneToMany(() => Order, order => order.user)
  orders: Order[];

  @OneToMany(() => CoachCall, coachCall => coachCall.user)
  coachCalls: CoachCall[];

  @OneToMany(() => Ticket, ticket => ticket.user)
  tickets: Ticket[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
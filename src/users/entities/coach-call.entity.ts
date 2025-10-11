import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';

@Entity('coach_calls')
export class CoachCall {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column({ type: 'timestamp' })
  callDate: Date;

  @Column({ type: 'int' }) // Duration in minutes
  duration: number;

  @Column({ length: 20, default: 'COMPLETED' })
  status: string; // COMPLETED, MISSED, CANCELLED

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ length: 100, nullable: true })
  coachName: string;

  // Relationships
  @ManyToOne(() => User, user => user.coachCalls)
  @JoinColumn({ name: 'userId' })
  user: User;

  @CreateDateColumn()
  createdAt: Date;
}
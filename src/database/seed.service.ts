import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { CoachCall } from '../users/entities/coach-call.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { OrderStatus, PaymentMethod } from '../common/enums';
import { seedCommunicationLogs } from './seed-communication-logs';
import { CommunicationLog } from '../tickets/entities/communication-log.entity';

@Injectable()
export class SeedService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(CoachCall)
    private coachCallRepository: Repository<CoachCall>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
    @InjectRepository(CommunicationLog)
    private communicationLogRepository: Repository<CommunicationLog>,
  ) {}

  async seedDatabase(): Promise<void> {
    // console.log('🌱 Starting database seeding...');

    // // Clear existing data
    // await this.clearDatabase();

    // // Create demo users with different eligibility scenarios
    // const users = await this.createDemoUsers();

    // // Create orders for each user
    // for (const user of users) {
    //   await this.createOrdersForUser(user);
    //   await this.createCoachCallsForUser(user);
    // }

    // Seed communication logs (fresh demo)
    await this.seedCommunicationLogsOnly();

    console.log('🌱 Database seeding completed!');
  }

  // Only seed communication logs, do not clear any other data
  async seedCommunicationLogsOnly(): Promise<void> {
    // Check if communication_logs table already has data
    const count = await this.communicationLogRepository.count();
    if (count > 0) {
      console.log('ℹ️  Communication logs already seeded, skipping.');
      return;
    }
    await seedCommunicationLogs(this.communicationLogRepository);
  }

  private async clearDatabase(): Promise<void> {
    console.log('🗑️  Clearing existing data...');

    // Clear tables with foreign key dependencies first using query builder
    const orderItemCount = await this.orderItemRepository.count();
    if (orderItemCount > 0) {
      await this.orderItemRepository.createQueryBuilder().delete().execute();
    }

    const orderCount = await this.orderRepository.count();
    if (orderCount > 0) {
      await this.orderRepository.createQueryBuilder().delete().execute();
    }

    const coachCallCount = await this.coachCallRepository.count();
    if (coachCallCount > 0) {
      await this.coachCallRepository.createQueryBuilder().delete().execute();
    }

    const userCount = await this.userRepository.count();
    if (userCount > 0) {
      await this.userRepository.createQueryBuilder().delete().execute();
    }

    console.log('🗑️  Database cleared!');
  }

  private async createDemoUsers(): Promise<User[]> {
    const demoUsers = [
      // Category A - Eligible Users
      {
        name: 'Arjun Sharma',
        email: 'arjun.sharma@email.com',
        phone: '9876543210',
        treatmentStartDate: new Date('2024-04-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 4,
        hasPreviousRefund: false,
        isActive: true,
      },
      {
        name: 'Priya Patel',
        email: 'priya.patel@email.com',
        phone: '9876543211',
        treatmentStartDate: new Date('2024-02-01'),
        treatmentPeriodMonths: 8,
        totalCoachCalls: 5,
        hasPreviousRefund: false,
        isActive: true,
      },
      {
        name: 'Rohit Kumar',
        email: 'rohit.kumar@email.com',
        phone: '9876543212',
        treatmentStartDate: new Date('2023-10-01'),
        treatmentPeriodMonths: 12,
        totalCoachCalls: 8,
        hasPreviousRefund: false,
        isActive: true,
      },
      {
        name: 'Anaya Singh',
        email: 'anaya.singh@email.com',
        phone: '9876543213',
        treatmentStartDate: new Date('2024-05-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 3,
        hasPreviousRefund: false,
        isActive: true,
      },

      // Category B - Ineligible Users
      {
        name: 'Vikash Gupta',
        email: 'vikash.gupta@email.com',
        phone: '9876543214',
        treatmentStartDate: new Date('2024-06-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 2, // Insufficient coach calls
        hasPreviousRefund: false,
        isActive: true,
      },
      {
        name: 'Sneha Reddy',
        email: 'sneha.reddy@email.com',
        phone: '9876543215',
        treatmentStartDate: new Date('2024-01-01'),
        treatmentPeriodMonths: 8,
        totalCoachCalls: 4,
        hasPreviousRefund: true, // Already received refund
        lastRefundDate: new Date('2024-08-15'),
        totalRefundReceived: 12000,
        isActive: true,
      },
      {
        name: 'Karan Verma',
        email: 'karan.verma@email.com',
        phone: '9876543216',
        treatmentStartDate: new Date('2024-03-01'),
        treatmentPeriodMonths: 5,
        totalCoachCalls: 4,
        hasPreviousRefund: false,
        isActive: true,
      },

      // Edge Case User
      {
        name: 'Meera Joshi',
        email: 'meera.joshi@email.com',
        phone: '9876543217',
        treatmentStartDate: new Date('2024-04-15'),
        treatmentPeriodMonths: 8,
        totalCoachCalls: 3,
        hasPreviousRefund: false,
        isActive: true,
      },
    ];

    const savedUsers: User[] = [];
    for (const userData of demoUsers) {
      const user = this.userRepository.create(userData);
      const savedUser = await this.userRepository.save(user);
      savedUsers.push(savedUser);
      console.log(`👤 Created user: ${savedUser.name} (${savedUser.email})`);
    }

    return savedUsers;
  }

  private async createOrdersForUser(user: User): Promise<void> {
    const orderScenarios = {
      // Different scenarios based on user eligibility
      'arjun.sharma@email.com': {
        kitCount: 5,
        paymentMix: ['PREPAID'],
        productCounts: [4, 3, 5, 3, 4],
      },
      'priya.patel@email.com': {
        kitCount: 8,
        paymentMix: ['COD', 'PREPAID'],
        productCounts: [4, 3, 5, 3, 4, 3, 5, 4],
      },
      'rohit.kumar@email.com': {
        kitCount: 12,
        paymentMix: ['COD', 'PREPAID'],
        productCounts: [4, 3, 5, 3, 4, 5, 3, 4, 3, 5, 4, 3],
      },
      'anaya.singh@email.com': {
        kitCount: 5,
        paymentMix: ['PREPAID'],
        productCounts: [4, 3, 5, 3, 4],
      },
      'vikash.gupta@email.com': {
        kitCount: 3,
        paymentMix: ['PREPAID'],
        productCounts: [4, 3, 5],
      }, // Insufficient kits
      'sneha.reddy@email.com': {
        kitCount: 8,
        paymentMix: ['PREPAID'],
        productCounts: [4, 3, 5, 3, 4, 3, 5, 4],
      },
      'karan.verma@email.com': {
        kitCount: 4,
        paymentMix: ['PREPAID'],
        productCounts: [2, 3, 4, 3],
      }, // Invalid kit (2 products)
      'meera.joshi@email.com': {
        kitCount: 6,
        paymentMix: ['COD'],
        productCounts: [4, 3, 5, 3, 4, 3],
      }, // Mixed scenario
    };

    const scenario = orderScenarios[user.email] || {
      kitCount: 5,
      paymentMix: ['PREPAID'],
      productCounts: [3, 3, 3, 3, 3],
    };

    for (let i = 0; i < scenario.kitCount; i++) {
      const paymentMethod = scenario.paymentMix[
        i % scenario.paymentMix.length
      ] as PaymentMethod;
      const productCount = scenario.productCounts[i];

      // Create order dates with proper intervals
      const orderDate = new Date(user.treatmentStartDate);
      orderDate.setMonth(orderDate.getMonth() + i);

      const deliveredDate = new Date(orderDate);
      deliveredDate.setDate(
        deliveredDate.getDate() + Math.floor(Math.random() * 7) + 1,
      ); // 1-7 days after order

      const order = this.orderRepository.create({
        userId: user.id,
        orderNumber: `TRY${Date.now()}${i}`,
        totalAmount: Math.floor(Math.random() * 2000) + 1500, // ₹1500-3500
        status: OrderStatus.DELIVERED,
        paymentMethod,
        orderDate: orderDate.toISOString().slice(0, 10), // 'YYYY-MM-DD' string
        deliveredAt: deliveredDate.toISOString().slice(0, 10), // 'YYYY-MM-DD' string
        productCount,
        isValidKit: productCount >= 3,
        deliveryAddress: 'Demo Address, City, State - 123456',
        trackingNumber: `TR${Math.floor(Math.random() * 1000000)}`,
      });

      const savedOrder = await this.orderRepository.save(order);
      // Create order items
      await this.createOrderItems(savedOrder, productCount);
    }
  }

  private async createOrderItems(
    order: Order,
    productCount: number,
  ): Promise<void> {
    const products = [
      { name: 'Hair Growth Oil', category: 'Hair Oil', basePrice: 599 },
      { name: 'Hair Growth Shampoo', category: 'Shampoo', basePrice: 399 },
      { name: 'Hair Growth Tablets', category: 'Tablets', basePrice: 799 },
      { name: 'Hair Growth Serum', category: 'Serum', basePrice: 699 },
      {
        name: 'Hair Growth Conditioner',
        category: 'Conditioner',
        basePrice: 449,
      },
    ];

    for (let i = 0; i < productCount; i++) {
      const product = products[i % products.length];
      const quantity = 1;
      const unitPrice =
        product.basePrice + Math.floor(Math.random() * 200) - 100; // ±100 variation

      const orderItem = this.orderItemRepository.create({
        orderId: order.id,
        productName: product.name,
        productSku: `SKU-${product.category.toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
        quantity,
        unitPrice,
        totalPrice: unitPrice * quantity,
        category: product.category,
      });

      await this.orderItemRepository.save(orderItem);
    }
  }

  private async createCoachCallsForUser(user: User): Promise<void> {
    const callCount = user.totalCoachCalls;

    for (let i = 0; i < callCount; i++) {
      const callDate = new Date(user.treatmentStartDate);
      callDate.setDate(
        callDate.getDate() + i * 30 + Math.floor(Math.random() * 10),
      ); // ~Monthly with variation

      const coachCall = this.coachCallRepository.create({
        userId: user.id,
        callDate,
        duration: Math.floor(Math.random() * 20) + 15, // 15-35 minutes
        status: 'COMPLETED',
        notes: `Call ${i + 1}: Discussed progress, recommended continued treatment`,
        coachName: ['Dr. Sharma', 'Dr. Patel', 'Dr. Kumar'][i % 3],
      });

      await this.coachCallRepository.save(coachCall);
    }
  }
}

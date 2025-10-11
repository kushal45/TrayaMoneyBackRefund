import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { User } from './entities/user.entity';
import { CoachCall } from './entities/coach-call.entity';
import { Order } from '../orders/entities/order.entity';
import {
  CreateUserDto,
  UpdateUserDto,
  UserResponseDto,
  UserListResponseDto,
} from './dto';
import { DEFAULT_API_RESPONSE } from '../common/constants';
import { ApiResponse } from '../common/interfaces';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(CoachCall)
    private coachCallRepository: Repository<CoachCall>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
  ) {}

  async create(
    createUserDto: CreateUserDto,
  ): Promise<ApiResponse<UserResponseDto>> {
    try {
      // Check if user already exists by email
      const existingUser = await this.userRepository.findOne({
        where: { email: createUserDto.email },
      });

      if (existingUser) {
        throw new ConflictException('User with this email already exists');
      }

      // Create new user
      const userData: Partial<User> = {
        ...createUserDto,
        treatmentStartDate: new Date(createUserDto.treatmentStartDate),
        lastRefundDate: createUserDto.lastRefundDate
          ? new Date(createUserDto.lastRefundDate)
          : undefined,
      };

      const user = this.userRepository.create(userData);
      const savedUser = await this.userRepository.save(user);

      return {
        ...DEFAULT_API_RESPONSE,
        data: this.transformUserToDto(savedUser),
        message: 'User created successfully',
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      throw new BadRequestException('Failed to create user: ' + error.message);
    }
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
  ): Promise<ApiResponse<UserListResponseDto>> {
    try {
      const skip = (page - 1) * limit;

      const [users, total] = await this.userRepository.findAndCount({
        skip,
        take: limit,
        order: { createdAt: 'DESC' },
        relations: ['orders', 'coachCalls'],
      });

      const userDtos = users.map((user) => this.transformUserToDto(user));

      return {
        ...DEFAULT_API_RESPONSE,
        data: {
          users: userDtos,
          total,
          page,
          limit,
        },
        message: `Found ${total} users`,
      };
    } catch (error) {
      throw new BadRequestException('Failed to fetch users: ' + error.message);
    }
  }

  async findOne(id: string): Promise<ApiResponse<UserResponseDto>> {
    try {
      const user = await this.userRepository.findOne({
        where: { id },
        relations: ['orders', 'coachCalls', 'tickets'],
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      return {
        ...DEFAULT_API_RESPONSE,
        data: this.transformUserToDto(user),
        message: 'User found successfully',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to fetch user: ' + error.message);
    }
  }

  async findByEmail(email: string): Promise<ApiResponse<UserResponseDto>> {
    try {
      const user = await this.userRepository.findOne({
        where: { email },
        relations: ['orders', 'coachCalls', 'tickets'],
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      return {
        ...DEFAULT_API_RESPONSE,
        data: this.transformUserToDto(user),
        message: 'User found successfully',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to fetch user: ' + error.message);
    }
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
  ): Promise<ApiResponse<UserResponseDto>> {
    try {
      const user = await this.userRepository.findOne({ where: { id } });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      // Update fields if provided
      const updateData: any = { ...updateUserDto };

      if (updateUserDto.treatmentStartDate) {
        updateData.treatmentStartDate = new Date(
          updateUserDto.treatmentStartDate,
        );
      }

      if (updateUserDto.lastRefundDate) {
        updateData.lastRefundDate = new Date(updateUserDto.lastRefundDate);
      }

      await this.userRepository.update(id, updateData);

      const updatedUser = await this.userRepository.findOne({
        where: { id },
        relations: ['orders', 'coachCalls', 'tickets'],
      });

      if (!updatedUser) {
        throw new NotFoundException('User not found after update');
      }

      return {
        ...DEFAULT_API_RESPONSE,
        data: this.transformUserToDto(updatedUser),
        message: 'User updated successfully',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to update user: ' + error.message);
    }
  }

  async remove(id: string): Promise<ApiResponse<null>> {
    try {
      const user = await this.userRepository.findOne({ where: { id } });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      // Soft delete by setting isActive to false
      await this.userRepository.update(id, { isActive: false });

      return {
        ...DEFAULT_API_RESPONSE,
        data: null,
        message: 'User deactivated successfully',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to remove user: ' + error.message);
    }
  }

  async getUserStats(id: string): Promise<ApiResponse<any>> {
    try {
      const user = await this.userRepository.findOne({
        where: { id },
        relations: ['orders', 'coachCalls', 'tickets'],
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      // Calculate user statistics
      const deliveredOrders =
        user.orders?.filter((order) => order.status === 'DELIVERED') || [];
      const validKits = deliveredOrders.filter((order) => order.isValidKit);
      const totalAmountSpent = deliveredOrders.reduce(
        (sum, order) => sum + parseFloat(order.totalAmount.toString()),
        0,
      );
      const totalCoachCalls = user.coachCalls?.length || 0;
      const activeTickets =
        user.tickets?.filter(
          (ticket) =>
            ticket.status !== 'RESOLVED' && ticket.status !== 'REJECTED',
        ) || [];

      const stats = {
        totalOrders: user.orders?.length || 0,
        deliveredOrders: deliveredOrders.length,
        validKits: validKits.length,
        totalAmountSpent,
        totalCoachCalls,
        activeTickets: activeTickets.length,
        treatmentDays: this.calculateTreatmentDays(user.treatmentStartDate),
        eligibilityIndicators: {
          hasRequiredKits:
            validKits.length >=
            this.getRequiredKitsCount(user.treatmentPeriodMonths),
          hasMinimumCoachCalls: totalCoachCalls >= 3,
          noPreviousRefund: !user.hasPreviousRefund,
          isActiveUser: user.isActive,
        },
      };

      return {
        ...DEFAULT_API_RESPONSE,
        data: {
          user: this.transformUserToDto(user),
          stats,
        },
        message: 'User statistics retrieved successfully',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(
        'Failed to fetch user stats: ' + error.message,
      );
    }
  }

  async searchUsers(
    query: string,
    page: number = 1,
    limit: number = 10,
  ): Promise<ApiResponse<UserListResponseDto>> {
    try {
      const skip = (page - 1) * limit;

      const queryBuilder = this.userRepository.createQueryBuilder('user');

      queryBuilder
        .where('user.name ILIKE :query', { query: `%${query}%` })
        .orWhere('user.email ILIKE :query', { query: `%${query}%` })
        .orWhere('user.phone ILIKE :query', { query: `%${query}%` })
        .leftJoinAndSelect('user.orders', 'orders')
        .leftJoinAndSelect('user.coachCalls', 'coachCalls')
        .orderBy('user.createdAt', 'DESC')
        .skip(skip)
        .take(limit);

      const [users, total] = await queryBuilder.getManyAndCount();
      const userDtos = users.map((user) => this.transformUserToDto(user));

      return {
        ...DEFAULT_API_RESPONSE,
        data: {
          users: userDtos,
          total,
          page,
          limit,
        },
        message: `Found ${total} users matching "${query}"`,
      };
    } catch (error) {
      throw new BadRequestException('Failed to search users: ' + error.message);
    }
  }

  private transformUserToDto(user: User): UserResponseDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      treatmentStartDate: user.treatmentStartDate,
      treatmentPeriodMonths: user.treatmentPeriodMonths,
      totalCoachCalls: user.totalCoachCalls,
      hasPreviousRefund: user.hasPreviousRefund,
      lastRefundDate: user.lastRefundDate,
      totalRefundReceived: parseFloat(user.totalRefundReceived.toString()),
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private calculateTreatmentDays(startDate: Date): number {
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - startDate.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  private getRequiredKitsCount(treatmentPeriodMonths: number): number {
    switch (treatmentPeriodMonths) {
      case 5:
        return 5;
      case 8:
        return 8;
      case 12:
        return 12;
      default:
        return 5;
    }
  }
}

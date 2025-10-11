import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EligibilityController } from './eligibility.controller';
import { EligibilityService } from './eligibility.service';
import { EligibilityRuleFactory } from './factories/eligibility-rule.factory';
import { EligibilityAssessmentBuilder } from './builders/eligibility-assessment.builder';

// Import all validator classes
import { PreviousRefundRule } from './validators/previous-refund.validator';
import { KitRequirementsRule } from './validators/kit-requirements.validator';
import { CoachCallsRule } from './validators/coach-calls.validator';
import { DeliveryTimeframesRule } from './validators/additional.validators';
import { TicketTimingRule } from './validators/additional.validators';
import { KitValidationRule } from './validators/additional.validators';
import { TreatmentDurationRule } from './validators/additional.validators';

// Import entities
import { User } from '../users/entities/user.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { CoachCall } from '../users/entities/coach-call.entity';
// Note: Ticket, CommunicationLog, RefundCalculation entities will be added when available

/**
 * EligibilityModule - Comprehensive module for refund eligibility assessment
 *
 * Features:
 * - Strategy Pattern for individual rule validation
 * - Factory Pattern for rule creation and management
 * - Builder Pattern for complex assessment construction
 * - Dependency Injection for loose coupling
 * - Enterprise-grade modular architecture
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Order,
      OrderItem,
      CoachCall,
      // Note: Ticket, CommunicationLog, RefundCalculation will be added when entities are available
    ]),
  ],
  controllers: [EligibilityController],
  providers: [
    // Core service
    EligibilityService,

    // Design pattern components
    EligibilityRuleFactory,
    EligibilityAssessmentBuilder,

    // Strategy pattern validators
    PreviousRefundRule,
    KitRequirementsRule,
    CoachCallsRule,
    DeliveryTimeframesRule,
    TicketTimingRule,
    KitValidationRule,
    TreatmentDurationRule,
  ],
  exports: [
    // Export service for use in other modules
    EligibilityService,

    // Export factory and builder for advanced usage
    EligibilityRuleFactory,
    EligibilityAssessmentBuilder,
  ],
})
export class EligibilityModule {}

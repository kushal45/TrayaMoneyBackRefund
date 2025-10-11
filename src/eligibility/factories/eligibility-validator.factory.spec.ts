import { Test, TestingModule } from '@nestjs/testing';
import { EligibilityRuleFactory } from './eligibility-rule.factory';
import { PreviousRefundRule } from '../validators/previous-refund.validator';
import { KitRequirementsRule } from '../validators/kit-requirements.validator';
import { CoachCallsRule } from '../validators/coach-calls.validator';
import {
  DeliveryTimeframesRule,
  TicketTimingRule,
  KitValidationRule,
  TreatmentDurationRule,
} from '../validators/additional.validators';
import { EligibilityRuleType } from '../interfaces/eligibility.interfaces';

describe('EligibilityRuleFactory', () => {
  let factory: EligibilityRuleFactory;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EligibilityRuleFactory,
        PreviousRefundRule,
        KitRequirementsRule,
        CoachCallsRule,
        DeliveryTimeframesRule,
        TicketTimingRule,
        KitValidationRule,
        TreatmentDurationRule,
      ],
    }).compile();

    factory = module.get<EligibilityRuleFactory>(EligibilityRuleFactory);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Rule Creation and Retrieval', () => {
    it('should successfully create Previous Refund rule', () => {
      const rule = factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(PreviousRefundRule);
      expect(rule.ruleName).toBe('Previous Refund Check');
      expect(rule.priority).toBe(1);
      expect((rule as any).weight).toBe(25);
      expect((rule as any).isCritical).toBe(true);
    });

    it('should successfully create Kit Requirements rule', () => {
      const rule = factory.createRule(EligibilityRuleType.KIT_REQUIREMENTS);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(KitRequirementsRule);
      expect(rule.ruleName).toBe('Kit Requirements Check');
      expect(rule.priority).toBe(2);
      expect((rule as any).weight).toBe(20);
      expect((rule as any).isCritical).toBe(true);
    });

    it('should successfully create Coach Calls rule', () => {
      const rule = factory.createRule(EligibilityRuleType.COACH_CALLS);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(CoachCallsRule);
      expect(rule.ruleName).toBe('Coach Calls Check');
      expect(rule.priority).toBe(3);
      expect((rule as any).weight).toBe(15);
      expect((rule as any).isCritical).toBe(true);
    });

    it('should successfully create Delivery Timeframes rule', () => {
      const rule = factory.createRule(EligibilityRuleType.DELIVERY_TIMEFRAMES);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(DeliveryTimeframesRule);
      expect(rule.ruleName).toBe('Delivery Timeframes Check');
    });

    it('should successfully create Ticket Timing rule', () => {
      const rule = factory.createRule(EligibilityRuleType.TICKET_TIMING);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(TicketTimingRule);
      expect(rule.ruleName).toBe('Ticket Timing Check');
    });

    it('should successfully create Kit Validation rule', () => {
      const rule = factory.createRule(EligibilityRuleType.KIT_VALIDATION);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(KitValidationRule);
      expect(rule.ruleName).toBe('Kit Validation Check');
    });

    it('should successfully create Treatment Duration rule', () => {
      const rule = factory.createRule(EligibilityRuleType.TREATMENT_DURATION);

      expect(rule).toBeDefined();
      expect(rule).toBeInstanceOf(TreatmentDurationRule);
      expect(rule.ruleName).toBe('Treatment Duration Check');
    });

    it('should throw error for non-existent rule type', () => {
      expect(() =>
        factory.createRule('NON_EXISTENT_RULE' as EligibilityRuleType),
      ).toThrow('Unknown eligibility rule type: NON_EXISTENT_RULE');
    });
  });

  describe('Create All Rules', () => {
    it('should return all registered rules', () => {
      const rules = factory.createAllRules();

      expect(rules).toBeDefined();
      expect(Array.isArray(rules)).toBe(true);
      expect(rules.length).toBe(7); // All 7 registered rules

      // Check that all expected rules are present
      const ruleNames = rules.map((r) => r.ruleName);
      expect(ruleNames).toContain('Previous Refund Check');
      expect(ruleNames).toContain('Kit Requirements Check');
      expect(ruleNames).toContain('Coach Calls Check');
      expect(ruleNames).toContain('Delivery Timeframes Check');
      expect(ruleNames).toContain('Ticket Timing Check');
      expect(ruleNames).toContain('Kit Validation Check');
      expect(ruleNames).toContain('Treatment Duration Check');
    });

    it('should return unique rule instances for each call', () => {
      const rules1 = factory.createAllRules();
      const rules2 = factory.createAllRules();

      expect(rules1.length).toBe(rules2.length);

      // Each call should return the same rule instances (dependency injection)
      for (let i = 0; i < rules1.length; i++) {
        expect(rules1[i].ruleName).toBe(rules2[i].ruleName);
        expect(rules1[i].priority).toBe(rules2[i].priority);
      }
    });
  });

  describe('Get Critical Rules', () => {
    it('should return only critical rules', () => {
      const criticalRules = factory.getCriticalRules();

      expect(criticalRules).toBeDefined();
      expect(Array.isArray(criticalRules)).toBe(true);
      expect(criticalRules.length).toBeGreaterThan(0);

      // All returned rules should be critical
      criticalRules.forEach((rule) => {
        expect((rule as any).isCritical).toBe(true);
      });

      // Should include the main critical rules
      const ruleNames = criticalRules.map((r) => r.ruleName);
      expect(ruleNames).toContain('Previous Refund Check');
      expect(ruleNames).toContain('Kit Requirements Check');
      expect(ruleNames).toContain('Coach Calls Check');
    });
  });

  describe('Get Rules By Priority', () => {
    it('should return rules sorted by priority', () => {
      const sortedRules = factory.getRulesByPriority();

      expect(sortedRules).toBeDefined();
      expect(Array.isArray(sortedRules)).toBe(true);
      expect(sortedRules.length).toBeGreaterThan(0);

      // Check that rules are sorted by priority (ascending)
      for (let i = 1; i < sortedRules.length; i++) {
        expect(sortedRules[i].priority).toBeGreaterThanOrEqual(
          sortedRules[i - 1].priority,
        );
      }

      // First rule should have the lowest priority number
      expect(sortedRules[0].priority).toBe(1);
      expect(sortedRules[0].ruleName).toBe('Previous Refund Check');
    });
  });

  describe('Rule Metadata', () => {
    it('should return comprehensive metadata for all rules', () => {
      const metadata = factory.getRuleMetadata();

      expect(metadata).toBeDefined();
      expect(Array.isArray(metadata)).toBe(true);
      expect(metadata.length).toBe(7);

      metadata.forEach((meta) => {
        expect(meta.ruleType).toBeDefined();
        expect(meta.name).toBeDefined();
        expect(meta.description).toBeDefined();
        expect(typeof meta.weight).toBe('number');
        expect(typeof meta.isCritical).toBe('boolean');
        expect(meta.parameters).toBeDefined();
        expect(typeof meta.parameters).toBe('object');
      });
    });

    it('should return correct metadata for Previous Refund rule', () => {
      const metadata = factory.getRuleMetadata();
      const previousRefundMeta = metadata.find(
        (m) => m.name === 'Previous Refund Check',
      );

      expect(previousRefundMeta).toBeDefined();
      expect(previousRefundMeta?.isCritical).toBe(true);
      expect(previousRefundMeta?.weight).toBe(25);
      expect(previousRefundMeta?.parameters).toEqual({
        rejectWindow: 45,
        checkBothUserFlagAndTickets: true,
      });
    });

    it('should return correct metadata for Kit Requirements rule', () => {
      const metadata = factory.getRuleMetadata();
      const kitRequirementsMeta = metadata.find(
        (m) => m.name === 'Kit Requirements Check',
      );

      expect(kitRequirementsMeta).toBeDefined();
      expect(kitRequirementsMeta?.isCritical).toBe(true);
      expect(kitRequirementsMeta?.weight).toBe(20);
      expect(kitRequirementsMeta?.parameters).toEqual({
        5: { required: 5, timeframe: 6 },
        8: { required: 8, timeframe: 9 },
        12: { required: 12, timeframe: 13 },
      });
    });

    it('should return correct metadata for Coach Calls rule', () => {
      const metadata = factory.getRuleMetadata();
      const coachCallsMeta = metadata.find(
        (m) => m.name === 'Coach Calls Check',
      );

      expect(coachCallsMeta).toBeDefined();
      expect(coachCallsMeta?.isCritical).toBe(true);
      expect(coachCallsMeta?.weight).toBe(15);
      expect(coachCallsMeta?.parameters).toEqual({
        minimumCalls: 3,
        mustBeCompleted: true,
      });
    });
  });

  describe('Rule Registry Management', () => {
    it('should check if rule types exist', () => {
      expect(factory.hasRule(EligibilityRuleType.PREVIOUS_REFUND)).toBe(true);
      expect(factory.hasRule(EligibilityRuleType.KIT_REQUIREMENTS)).toBe(true);
      expect(factory.hasRule(EligibilityRuleType.COACH_CALLS)).toBe(true);
      expect(factory.hasRule(EligibilityRuleType.DELIVERY_TIMEFRAMES)).toBe(
        true,
      );
      expect(factory.hasRule(EligibilityRuleType.TICKET_TIMING)).toBe(true);
      expect(factory.hasRule(EligibilityRuleType.KIT_VALIDATION)).toBe(true);
      expect(factory.hasRule(EligibilityRuleType.TREATMENT_DURATION)).toBe(
        true,
      );

      expect(factory.hasRule('NON_EXISTENT_RULE' as EligibilityRuleType)).toBe(
        false,
      );
    });

    it('should return all available rule types', () => {
      const availableTypes = factory.getAvailableRuleTypes();

      expect(availableTypes).toBeDefined();
      expect(Array.isArray(availableTypes)).toBe(true);
      expect(availableTypes.length).toBe(7);

      expect(availableTypes).toContain(EligibilityRuleType.PREVIOUS_REFUND);
      expect(availableTypes).toContain(EligibilityRuleType.KIT_REQUIREMENTS);
      expect(availableTypes).toContain(EligibilityRuleType.COACH_CALLS);
      expect(availableTypes).toContain(EligibilityRuleType.DELIVERY_TIMEFRAMES);
      expect(availableTypes).toContain(EligibilityRuleType.TICKET_TIMING);
      expect(availableTypes).toContain(EligibilityRuleType.KIT_VALIDATION);
      expect(availableTypes).toContain(EligibilityRuleType.TREATMENT_DURATION);
    });
  });

  describe('Factory Performance', () => {
    it('should efficiently create rules', () => {
      const startTime = Date.now();

      // Perform multiple rule creations
      for (let i = 0; i < 1000; i++) {
        factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);
        factory.createRule(EligibilityRuleType.KIT_REQUIREMENTS);
        factory.createRule(EligibilityRuleType.COACH_CALLS);
      }

      const endTime = Date.now();
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });

    it('should efficiently return all rules', () => {
      const startTime = Date.now();

      // Perform multiple getAllRules calls
      for (let i = 0; i < 100; i++) {
        factory.createAllRules();
      }

      const endTime = Date.now();
      expect(endTime - startTime).toBeLessThan(50); // Should complete within 50ms
    });

    it('should efficiently return metadata', () => {
      const startTime = Date.now();

      // Perform multiple metadata calls
      for (let i = 0; i < 100; i++) {
        factory.getRuleMetadata();
      }

      const endTime = Date.now();
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });

  describe('Integration with Rules', () => {
    it('should return functional rule instances', async () => {
      const rule = factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);

      expect(rule).toBeDefined();
      expect(typeof rule.validate).toBe('function');

      // Test that the rule is actually functional
      const mockContext = {
        userId: 'test-user',
        user: {
          id: 'test-user',
          name: 'Test User',
          email: 'test@example.com',
          treatmentStartDate: new Date('2024-01-01'),
          treatmentPeriodMonths: 5,
          totalCoachCalls: 5,
          hasPreviousRefund: false,
          totalRefundReceived: 0,
          isActive: true,
        },
        currentDate: new Date('2024-06-01'),
        orders: [],
        previousTickets: [],
        coachCalls: [],
      };

      const result = await rule.validate(mockContext);
      expect(result).toBeDefined();
      expect(result.ruleName).toBe('Previous Refund Check');
      expect(typeof result.passed).toBe('boolean');
      expect(typeof result.score).toBe('number');
      expect(typeof result.message).toBe('string');
    });

    it('should validate that all created rules implement IEligibilityRule interface', () => {
      const rules = factory.createAllRules();

      rules.forEach((rule) => {
        // Check that each rule has the required interface properties
        expect(rule.ruleName).toBeDefined();
        expect(typeof rule.ruleName).toBe('string');

        expect(rule.priority).toBeDefined();
        expect(typeof rule.priority).toBe('number');

        expect((rule as any).weight).toBeDefined();
        expect(typeof (rule as any).weight).toBe('number');

        expect(rule.validate).toBeDefined();
        expect(typeof rule.validate).toBe('function');
      });
    });

    it('should ensure all created rules have unique names', () => {
      const rules = factory.createAllRules();
      const ruleNames = new Set();

      rules.forEach((rule) => {
        // Each rule should have a unique name
        expect(ruleNames.has(rule.ruleName)).toBe(false);
        ruleNames.add(rule.ruleName);
      });

      expect(ruleNames.size).toBe(rules.length);
    });
  });

  describe('Factory Error Handling', () => {
    it('should handle invalid rule type gracefully', () => {
      const invalidRuleTypes = [
        'INVALID',
        'random-string',
        '123',
        'PREVIOUS_REFUND_INVALID',
        'kit_requirements', // lowercase
        'Coach Calls Check', // rule name instead of type
      ];

      invalidRuleTypes.forEach((invalidType) => {
        expect(() =>
          factory.createRule(invalidType as EligibilityRuleType),
        ).toThrow(`Unknown eligibility rule type: ${invalidType}`);
      });
    });

    it('should handle null or undefined parameters gracefully', () => {
      expect(() => factory.createRule(null as any)).toThrow();
      expect(() => factory.createRule(undefined as any)).toThrow();
    });

    it('should handle hasRule with invalid types', () => {
      const invalidTypes = ['INVALID', '', null, undefined];

      invalidTypes.forEach((invalidType) => {
        expect(() => factory.hasRule(invalidType as any)).not.toThrow();
        expect(factory.hasRule(invalidType as any)).toBe(false);
      });
    });
  });

  describe('Factory Consistency', () => {
    it('should return consistent rule instances between calls', () => {
      const rule1 = factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);
      const rule2 = factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);

      // Should return the same instance (dependency injection)
      expect(rule1).toBe(rule2);
      expect(rule1.ruleName).toBe(rule2.ruleName);
      expect(rule1.priority).toBe(rule2.priority);
      expect((rule1 as any).weight).toBe((rule2 as any).weight);
    });

    it('should maintain rule registry integrity', () => {
      const initialCount = factory.getAvailableRuleTypes().length;

      // Create rules multiple times
      for (let i = 0; i < 10; i++) {
        factory.createRule(EligibilityRuleType.PREVIOUS_REFUND);
        factory.createAllRules();
      }

      const finalCount = factory.getAvailableRuleTypes().length;
      expect(finalCount).toBe(initialCount);
    });

    it('should provide consistent metadata across calls', () => {
      const metadata1 = factory.getRuleMetadata();
      const metadata2 = factory.getRuleMetadata();

      expect(metadata1.length).toBe(metadata2.length);

      for (let i = 0; i < metadata1.length; i++) {
        expect(metadata1[i].ruleType).toBe(metadata2[i].ruleType);
        expect(metadata1[i].name).toBe(metadata2[i].name);
        expect(metadata1[i].weight).toBe(metadata2[i].weight);
        expect(metadata1[i].isCritical).toBe(metadata2[i].isCritical);
      }
    });
  });
});

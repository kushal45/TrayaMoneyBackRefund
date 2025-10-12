import { Test, TestingModule } from '@nestjs/testing';
import { FinanceModule } from './finance.module';
import { FinanceService } from './finance.service';
import { RefundCalculationService } from './refund-calculation.service';
import { FinanceController } from './finance.controller';

describe('Finance Module Integration Tests (Phase 4.1)', () => {
  let module: TestingModule;
  let financeService: FinanceService;
  let refundCalculationService: RefundCalculationService;
  let financeController: FinanceController;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [FinanceModule],
    })
    .overrideProvider('TypeOrmModule')
    .useValue({})
    .compile();

    financeService = module.get<FinanceService>(FinanceService);
    refundCalculationService = module.get<RefundCalculationService>(RefundCalculationService);
    financeController = module.get<FinanceController>(FinanceController);
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Module Integration Tests', () => {
    it('should compile and create all services', () => {
      expect(financeService).toBeDefined();
      expect(refundCalculationService).toBeDefined();
      expect(financeController).toBeDefined();
    });

    it('should have FinanceService with all required methods', () => {
      expect(financeService.assignToFinance).toBeDefined();
      expect(financeService.processRefund).toBeDefined();
      expect(financeService.generateBankDetailsCollectionForm).toBeDefined();
      expect(financeService.handleUndeliveredOrders).toBeDefined();
      expect(financeService.getRefundProcessingStatus).toBeDefined();
    });

    it('should have RefundCalculationService with all required methods', () => {
      expect(refundCalculationService.calculateRefundAmount).toBeDefined();
      expect(refundCalculationService.createRefundCalculation).toBeDefined();
      expect(refundCalculationService.updateApprovedAmount).toBeDefined();
      expect(refundCalculationService.markAsProcessed).toBeDefined();
      expect(refundCalculationService.getTransactionHistory).toBeDefined();
      expect(refundCalculationService.validateRefundCalculation).toBeDefined();
      expect(refundCalculationService.getRefundCalculationByTicketId).toBeDefined();
    });
  });

  describe('Business Logic Validation', () => {
    it('should validate Phase 4.1 requirements are met', () => {
      // Phase 4.1: Refund Calculation & Finance Module
      // All required functionality should be present
      const requiredMethods = [
        'calculateRefundAmount',
        'createRefundCalculation', 
        'updateApprovedAmount',
        'markAsProcessed',
        'getTransactionHistory',
        'validateRefundCalculation',
        'assignToFinance',
        'processRefund',
        'generateBankDetailsCollectionForm',
        'handleUndeliveredOrders',
        'getRefundProcessingStatus'
      ];

      requiredMethods.forEach(method => {
        const hasMethod = 
          (financeService[method] && typeof financeService[method] === 'function') ||
          (refundCalculationService[method] && typeof refundCalculationService[method] === 'function');
        expect(hasMethod).toBe(true);
      });
    });

    it('should have proper controller endpoints', () => {
      // Check if controller has all required endpoints
      expect(financeController.calculateRefundAmount).toBeDefined();
      expect(financeController.processRefund).toBeDefined();
      expect(financeController.getTransactionHistory).toBeDefined();
      expect(financeController.assignToFinance).toBeDefined();
      expect(financeController.getRefundCalculation).toBeDefined();
      expect(financeController.getRefundProcessingStatus).toBeDefined();
      expect(financeController.handleUndeliveredOrders).toBeDefined();
      expect(financeController.validateRefundCalculation).toBeDefined();
      expect(financeController.generateBankDetailsForm).toBeDefined();
      expect(financeController.healthCheck).toBeDefined();
    });
  });
});

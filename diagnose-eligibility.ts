/**
 * Comprehensive test script to diagnose eligibility classification issues
 * Run this script to understand exactly why users are being classified as Category B
 */

import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { EligibilityService } from './src/eligibility/eligibility.service';

async function diagnoseEligibilityIssues() {
  console.log('🔍 Starting eligibility diagnosis...\n');

  const app = await NestFactory.create(AppModule);
  const eligibilityService = app.get(EligibilityService);

  // Test specific users from seed data
  const testUsers = [
    {
      id: 'user-1', // Arjun Sharma - should be Category A
      email: 'arjun.sharma@email.com',
      expectedCategory: 'A',
      description:
        '5-month treatment, 4 coach calls, 5 valid kits, no previous refund',
    },
    {
      id: 'user-2', // Priya Patel - should be Category A
      email: 'priya.patel@email.com',
      expectedCategory: 'A',
      description:
        '8-month treatment, 5 coach calls, 8 valid kits, no previous refund',
    },
    {
      id: 'user-5', // Vikash Gupta - should be Category B
      email: 'vikash.gupta@email.com',
      expectedCategory: 'B',
      description:
        '5-month treatment, 2 coach calls, 3 kits (insufficient), no previous refund',
    },
    {
      id: 'user-6', // Sneha Reddy - should be Category B
      email: 'sneha.reddy@email.com',
      expectedCategory: 'B',
      description:
        '8-month treatment, 4 coach calls, 8 kits, HAS PREVIOUS REFUND (critical failure)',
    },
  ];

  for (const testUser of testUsers) {
    console.log(`\n=== Testing ${testUser.description} ===`);
    console.log(`Expected: Category ${testUser.expectedCategory}`);

    try {
      // Get full eligibility assessment
      const assessment = await eligibilityService.checkEligibility(testUser.id);

      console.log(`\n📊 ASSESSMENT RESULTS:`);
      console.log(`   Category: ${assessment.category}`);
      console.log(`   Eligible: ${assessment.isEligible}`);
      console.log(`   Overall Score: ${assessment.overallScore}`);
      console.log(`   Eligibility Level: ${assessment.eligibilityLevel}`);

      if (
        assessment.ineligibilityReasons &&
        assessment.ineligibilityReasons.length > 0
      ) {
        console.log(`\n❌ INELIGIBILITY REASONS:`);
        assessment.ineligibilityReasons.forEach((reason) => {
          console.log(`   • ${reason}`);
        });
      }

      console.log(`\n📋 RULE RESULTS:`);
      assessment.ruleResults.forEach((rule) => {
        const status = rule.passed ? '✅' : '❌';
        const critical = rule.criticalFailure ? ' (CRITICAL FAILURE)' : '';
        console.log(
          `   ${status} ${rule.ruleName}: ${rule.score}% - ${rule.message}${critical}`,
        );
      });

      if (assessment.category !== testUser.expectedCategory) {
        console.log(
          `\n🚨 MISMATCH! Expected Category ${testUser.expectedCategory}, got Category ${assessment.category}`,
        );

        // Analyze why this happened
        const criticalFailures = assessment.ruleResults.filter(
          (r) => r.criticalFailure && !r.passed,
        );
        const failedRules = assessment.ruleResults.filter((r) => !r.passed);
        const passRate =
          (assessment.ruleResults.length - failedRules.length) /
          assessment.ruleResults.length;

        if (criticalFailures.length > 0) {
          console.log(
            `   Reason: ${criticalFailures.length} critical rule(s) failed`,
          );
          criticalFailures.forEach((rule) => {
            console.log(`     • ${rule.ruleName}: ${rule.message}`);
          });
        } else if (passRate < 0.6) {
          console.log(
            `   Reason: Pass rate too low (${Math.round(passRate * 100)}% < 60%)`,
          );
          console.log(
            `   Failed rules: ${failedRules.length}/${assessment.ruleResults.length}`,
          );
        }
      } else {
        console.log(`\n✅ CORRECT CLASSIFICATION`);
      }

      console.log(`\n📈 CONTEXT DATA:`);
      const ctx = assessment.context;
      console.log(`   Treatment Days: ${ctx.treatmentDays}`);
      console.log(`   Delivered Kit Count: ${ctx.deliveredKitCount}`);
      console.log(`   Valid Kit Count: ${ctx.validKitCount}`);
      console.log(`   Required Kit Count: ${ctx.requiredKitCount}`);
      console.log(`   Coach Call Count: ${ctx.coachCallCount}`);
      console.log(`   Previous Refund Count: ${ctx.previousRefundCount}`);
      console.log(`   Days Since Last Order: ${ctx.daysSinceLastOrder}`);
    } catch (error) {
      console.log(`\n❌ ERROR: ${error.message}`);
    }
  }

  await app.close();
  console.log('\n🔍 Diagnosis complete!');
}

// Helper function to show eligibility criteria
function showEligibilityCriteria() {
  console.log('📝 ELIGIBILITY CRITERIA SUMMARY:');
  console.log('\n🔥 CRITICAL RULES (Must Pass):');
  console.log('   1. Previous Refund Check: hasPreviousRefund = false');
  console.log(
    '   2. Kit Requirements: validKitCount >= requiredKitCount (5/8/12 based on treatment period)',
  );
  console.log('   3. Coach Calls Check: completedCalls >= 3');

  console.log('\n⚖️ NON-CRITICAL RULES (Need 60% overall pass rate):');
  console.log('   4. Delivery Timeframes: Kits delivered within timeframe');
  console.log('   5. Ticket Timing: No recent tickets');
  console.log('   6. Kit Validation: Additional kit quality checks');
  console.log('   7. Treatment Duration: Minimum 3 months treatment');

  console.log('\n🎯 CLASSIFICATION LOGIC:');
  console.log(
    '   • Category A: isEligible = true (All critical rules pass + 60% overall pass rate)',
  );
  console.log(
    '   • Category B: isEligible = false (Any critical rule fails OR <60% pass rate)',
  );
  console.log('\n');
}

// Run the diagnosis
if (require.main === module) {
  showEligibilityCriteria();
  diagnoseEligibilityIssues().catch(console.error);
}

export { diagnoseEligibilityIssues, showEligibilityCriteria };

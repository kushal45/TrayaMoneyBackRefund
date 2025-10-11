/**
 * Manual test to demonstrate Category A eligibility
 * This script shows the exact criteria needed for a user to qualify for Category A
 */

// Ideal Category A User Profile
const categoryAUser = {
  id: 'test-user-a',
  name: 'Eligible User',
  email: 'eligible@example.com',
  treatmentStartDate: new Date('2024-01-01'), // 10 months ago
  treatmentPeriodMonths: 5, // 5-month treatment plan
  totalCoachCalls: 5, // More than minimum 3
  hasPreviousRefund: false, // Critical: No previous refunds
  totalRefundReceived: 0,
  isActive: true,
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-10-01'),
};

// Required: 5 valid kit deliveries for 5-month treatment
const categoryAOrders = [
  {
    id: 'order-001',
    orderNumber: 'ORD-001',
    orderDate: new Date('2024-01-15'),
    deliveredAt: new Date('2024-01-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4, // Valid kit (>3 products)
    isValidKit: true,
  },
  {
    id: 'order-002',
    orderNumber: 'ORD-002',
    orderDate: new Date('2024-02-15'),
    deliveredAt: new Date('2024-02-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4,
    isValidKit: true,
  },
  {
    id: 'order-003',
    orderNumber: 'ORD-003',
    orderDate: new Date('2024-03-15'),
    deliveredAt: new Date('2024-03-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4,
    isValidKit: true,
  },
  {
    id: 'order-004',
    orderNumber: 'ORD-004',
    orderDate: new Date('2024-04-15'),
    deliveredAt: new Date('2024-04-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4,
    isValidKit: true,
  },
  {
    id: 'order-005',
    orderNumber: 'ORD-005',
    orderDate: new Date('2024-05-15'),
    deliveredAt: new Date('2024-05-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4,
    isValidKit: true,
  },
];

// Required: At least 3 completed coach calls
const categoryACoachCalls = [
  {
    id: 'call-001',
    userId: 'test-user-a',
    callDate: new Date('2024-02-01'),
    duration: 30,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
  {
    id: 'call-002',
    userId: 'test-user-a',
    callDate: new Date('2024-03-01'),
    duration: 25,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
  {
    id: 'call-003',
    userId: 'test-user-a',
    callDate: new Date('2024-04-01'),
    duration: 35,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
  {
    id: 'call-004',
    userId: 'test-user-a',
    callDate: new Date('2024-05-01'),
    duration: 30,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
  {
    id: 'call-005',
    userId: 'test-user-a',
    callDate: new Date('2024-06-01'),
    duration: 40,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
];

// Category B User Profile (Ineligible due to previous refund)
const categoryBUser = {
  id: 'test-user-b',
  name: 'Ineligible User',
  email: 'ineligible@example.com',
  treatmentStartDate: new Date('2024-01-01'),
  treatmentPeriodMonths: 5,
  totalCoachCalls: 3,
  hasPreviousRefund: true, // Critical failure!
  totalRefundReceived: 499,
  lastRefundDate: new Date('2023-12-01'),
  isActive: true,
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-10-01'),
};

// Another Category B User Profile (Insufficient kits)
const categoryBUser2 = {
  id: 'test-user-b2',
  name: 'Insufficient Kits User',
  email: 'insufficient@example.com',
  treatmentStartDate: new Date('2024-06-01'), // Recent start
  treatmentPeriodMonths: 5,
  totalCoachCalls: 1,
  hasPreviousRefund: false,
  totalRefundReceived: 0,
  isActive: true,
  createdAt: new Date('2024-06-01'),
  updatedAt: new Date('2024-10-01'),
};

const categoryBOrders2 = [
  {
    id: 'order-006',
    orderNumber: 'ORD-006',
    orderDate: new Date('2024-06-15'),
    deliveredAt: new Date('2024-06-20'),
    totalAmount: 499,
    status: 'DELIVERED',
    productCount: 4,
    isValidKit: true,
  },
  // Only 1 kit delivered, needs 5 for 5-month treatment
];

const categoryBCoachCalls2 = [
  {
    id: 'call-006',
    userId: 'test-user-b2',
    callDate: new Date('2024-07-01'),
    duration: 30,
    status: 'COMPLETED',
    coachName: 'Dr. Smith',
  },
  // Only 1 call, needs minimum 3
];

console.log('=== ELIGIBILITY CRITERIA FOR CATEGORY A ===');
console.log('1. hasPreviousRefund: false (CRITICAL)');
console.log('2. Kit deliveries: Must equal treatment period (5 kits for 5-month treatment)');
console.log('3. Coach calls: Minimum 3 completed calls (CRITICAL)');
console.log('4. Pass rate: At least 60% of all validation rules must pass');
console.log('5. No critical rule failures');

console.log('\n=== CATEGORY A USER EXAMPLE ===');
console.log('User:', JSON.stringify(categoryAUser, null, 2));
console.log('Orders count:', categoryAOrders.length, '(Meets 5-kit requirement)');
console.log('Coach calls count:', categoryACoachCalls.length, '(Exceeds 3-call minimum)');

console.log('\n=== CATEGORY B USER EXAMPLES ===');
console.log('User B1 (Previous Refund):', JSON.stringify(categoryBUser, null, 2));
console.log('User B2 (Insufficient Requirements):', JSON.stringify(categoryBUser2, null, 2));
console.log('B2 Orders count:', categoryBOrders2.length, '(Needs 5 kits)');
console.log('B2 Coach calls count:', categoryBCoachCalls2.length, '(Needs 3 calls)');

console.log('\n=== DEBUGGING MANUAL TESTING ===');
console.log('If manual testing shows only Category B, check:');
console.log('1. User.hasPreviousRefund field value');
console.log('2. Count of delivered orders with isValidKit=true');
console.log('3. Count of coach calls with status=COMPLETED');
console.log('4. User.treatmentPeriodMonths vs required kit count');
console.log('5. Database seed data may not meet eligibility criteria');

module.exports = {
  categoryAUser,
  categoryAOrders,
  categoryACoachCalls,
  categoryBUser,
  categoryBUser2,
  categoryBOrders2,
  categoryBCoachCalls2,
};
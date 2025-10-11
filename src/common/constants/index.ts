// Eligibility Business Rules Constants
export const BUSINESS_RULES = {
  TREATMENT_PERIODS: {
    FIVE_MONTHS: 5,
    EIGHT_MONTHS: 8,
    TWELVE_MONTHS: 12,
  },

  REQUIRED_KITS: {
    FIVE_MONTH: 5,
    EIGHT_MONTH: 8,
    TWELVE_MONTH: 12,
  },

  TIMEFRAMES: {
    FIVE_MONTH_DELIVERY: 6, // months
    EIGHT_MONTH_DELIVERY: 9, // months
    TWELVE_MONTH_DELIVERY: 13, // months
    TICKET_RAISE_WINDOW: 30, // days from last kit order
  },

  MINIMUM_COACH_CALLS: 3,
  MINIMUM_PRODUCTS_PER_KIT: 3,

  CALL_INTERVALS: {
    REMINDER_MINUTES: 30,
    RETRY_MINUTES: 15,
    MAX_ATTEMPTS: 2,
  },

  REFUND_WINDOW: 45, // days to raise another ticket after rejection
};

// Default API Response Template
export const DEFAULT_API_RESPONSE = {
  success: true,
  message: 'Operation completed successfully',
  timestamp: new Date().toISOString(),
};

// Communication Templates Constants
export const COMMUNICATION_TEMPLATES = {
  WHATSAPP: {
    TICKET_CREATED:
      'Hi {name}, We have logged ticket {ticketId} for your Money Back request. Doctor assigned. TAT: {tat}. Slot: {slot}',
    CALL_REMINDER:
      'Greetings from Traya! You will receive a call from our doctor in 30 minutes for ticket {ticketId}',
    CALL_MISSED_1:
      "We called you for ticket {ticketId} but couldn't connect. Will try again in 15 minutes",
    CALL_MISSED_2:
      'Second attempt for ticket {ticketId}. Please book a new slot or call our support',
    REFUND_APPROVED:
      'Good news! Your refund of ₹{amount} for ticket {ticketId} has been approved',
    REFUND_REJECTED:
      'Your refund request {ticketId} has been reviewed. Reason: {reason}',
    BANK_DETAILS_REQUEST:
      'Hi {name}! Your refund for ticket {ticketId} is approved. Please share your bank details to process ₹{amount}',
  },

  EMAIL: {
    REFUND_APPROVED: 'Refund Approved - Ticket {ticketId}',
    REFUND_REJECTED: 'Refund Request Update - Ticket {ticketId}',
  },
};

// Demo Data Configuration
export const DEMO_CONFIG = {
  USERS_COUNT: 8,
  ORDERS_PER_USER: 5,
  COACH_CALLS_RANGE: [2, 5],
  REFUND_AMOUNTS_RANGE: [10000, 25000],
};

// System Configuration
export const SYSTEM_CONFIG = {
  DEFAULT_TAT_HOURS: 48,
  MAX_RETRIES: 3,
  PAGINATION_LIMIT: 10,
};

# Backend MVP Planning - Money Back Refund Flow

**Project Timeline:** Weekend Implementation (Submission: Monday/Tuesday)  

**Framework:** NestJS  
**Database:** PostgreSQL (via Docker)  
**Type:** Demo/Assignment Project  

## 🎯 MVP Objectives

Build a **demonstrable backend system** that showcases the money-back refund workflow with stubbed external services. Focus on **working endpoints** and **clear flow demonstration** rather than production-ready code.

## 📋 Backend Architecture Overview

src/
### Core Modules Structure
```
src/
├── app.module.ts
├── main.ts
├── users/
│   ├── users.service.ts
│   ├── users.controller.ts
│   └── dto/
├── orders/
│   ├── orders.service.ts
│   ├── orders.controller.ts
│   └── dto/
├── tickets/
│   ├── tickets.service.ts
│   ├── tickets.controller.ts
│   └── dto/
├── eligibility/
│   ├── eligibility.service.ts
│   ├── eligibility.controller.ts
│   └── dto/
├── communications/
│   ├── communications.service.ts
│   ├── communications.controller.ts
│   ├── templates/
│   └── dto/
├── doctor/
│   ├── doctor.service.ts
│   ├── doctor.controller.ts
│   └── dto/
├── complaints/
│   ├── complaints.service.ts
│   ├── complaints.controller.ts
│   └── dto/
├── finance/
│   ├── finance.service.ts
│   ├── finance.controller.ts
│   ├── refund-calculation.service.ts
│   └── dto/
├── common/
│   ├── interfaces/
│   ├── enums/
│   └── constants/
├── database/
│   ├── database.module.ts
│   └── ormconfig.ts
└── docker/
  └── docker-compose.yml
```

## 🚀 Implementation Phases (Priority Order)

### Phase 1: Foundation (Day 1 - Saturday)
**Priority: CRITICAL**


#### 1.1 Project & DB Setup (3 hours) ✅ COMPLETED
- [x] Initialize NestJS project with CLI
- [x] Setup basic project structure and modules
- [x] Configure TypeScript and basic linting
- [x] Add Docker support: create `docker-compose.yml` for PostgreSQL + app
- [x] Add database module and ORM config (TypeORM)
- [x] Create basic DTOs and interfaces

#### 1.2 Core Entities, DB Models & Migrations (3 hours) ✅ COMPLETED
- [x] Define DB entities/models for User, Order, CoachCall, Ticket, CommunicationLog, RefundCalculation
- [x] Use TypeORM for schema definition
- [x] Create and run DB migrations (via synchronize for development)
- [x] Seed demo data into PostgreSQL (8 users with varying eligibility scenarios)

#### 1.3 Users Module (2 hours)
- [x] `UsersService` with db storage
- [x] `UsersController` with basic CRUD endpoints
- [x] GET `/users` - List all users
- [x] GET `/users/:id` - Get user details
- [x] Sample data: 5-10 demo users with varying eligibility scenarios

### Phase 2: Core Business Logic (Day 1 Evening)
**Priority: CRITICAL**

#### 2.1 Eligibility Engine (4 hours)
- [ ] `EligibilityService` with comprehensive business rules
- [ ] **Primary Eligibility Criteria**:
  - No previous money-back refund received
  - Complete recommended kits purchased from Traya (5/8/12 kits based on treatment period)
  - Required kit delivery within timeframes:
    * 5 delivered kits within 6 months
    * 8 delivered kits within 9 months  
    * 12 delivered kits within 13 months
  - At least 3 connected calls with Hair Coach during treatment
  - Ticket raised within 30 days of placing 5th/8th/12th kit order
  - Kit validation: Order must contain >3 products to count as valid kit
- [ ] `checkEligibility(userId)` method returning detailed eligibility status
- [ ] `getIneligibilityReason(userId)` method for specific rejection reasons
- [ ] Category classification: A (eligible) vs B (ineligible) tickets

#### 2.2 Tickets Module (4 hours)
- [ ] `TicketsService` with comprehensive business logic
- [ ] `TicketsController` with category-specific operations
- [ ] **Core Endpoints**:
  - POST `/tickets/refund` - Create refund request (APP/CRM source)
  - GET `/tickets` - List tickets with filters (category, status, assignedTo)
  - GET `/tickets/:id` - Get detailed ticket with eligibility info
  - PATCH `/tickets/:id/assign` - Auto-assign to Doctor (Category A) or Complaints (Category B)
  - PATCH `/tickets/:id/verdict` - Update with doctor/agent verdict
- [ ] **Ticket Categories**:
  - Category A: Eligible users → Direct assignment to Doctor
  - Category B: Ineligible users → Assignment to Complaints team
- [ ] **Status Flow**: CREATED → ASSIGNED → IN_PROGRESS → RESOLVED/REJECTED
- [ ] Auto-generate ticket ID and timestamps

### Phase 3: Communication Stubs (Day 2 - Sunday Morning)
**Priority: HIGH** 

#### 3.1 Communications Module (3 hours)
- [ ] `CommunicationsService` with template-based messaging
- [ ] **WhatsApp Templates**:
  - Ticket creation confirmation (with ticket ID, subcategory, TAT, slot details)
  - Doctor/Agent slot reminder (30 mins before call)
  - Call attempt notifications (1st attempt, 2nd attempt, final attempt)
  - Refund approval/rejection notifications
  - Bank details collection for COD orders
- [ ] **SMS Stub**: `sendSMSMessage(to, message)` with logging
- [ ] **Email Templates**: Refund approval/rejection emails (stubbed)
- [ ] Communication log storage and retrieval
- [ ] GET `/communications` - View all communication logs
- [ ] GET `/communications/:ticketId` - View ticket-specific communications

#### 3.2 Doctor & Complaints Module (3 hours)
- [ ] `DoctorService` and `ComplaintsService` with realistic simulation
- [ ] **Doctor Workflow** (Category A tickets):
  - Access to eligibility checklist and AI summary of ticket comments
  - Call simulation with multiple attempt handling
  - Verdict options: "APPROVED", "REJECTED", "EXTRA_TREATMENT_NEEDED"
  - Predefined rejection reasons dropdown
  - Free kit prescription capability (1-2 kits for 5-month cases)
- [ ] **Complaints Team Workflow** (Category B tickets):
  - Handle ineligible cases with human review
  - Options: APPROVE_REFUND, REJECT, PROVIDE_FREE_KIT, SCHEDULE_DOCTOR_CONSULT
  - Same communication flow as doctor workflow
- [ ] **API Endpoints**:
  - POST `/doctor/consult/:ticketId` - Simulate doctor consultation
  - POST `/complaints/review/:ticketId` - Simulate complaints team review
  - GET `/doctor/checklist/:ticketId` - Get eligibility checklist for review

### Phase 4: Integration & Flow (Day 2 - Sunday Afternoon)
**Priority: HIGH** 

#### 4.1 Refund Calculation & Finance Module (3 hours)
- [ ] `RefundCalculationService` with transaction analysis
- [ ] **Refund Amount Calculation**:
  - Calculate total amount from all delivered orders
  - Deduct any previous refunds from finance tickets
  - Handle COD vs Prepaid order differences
  - Show calculated amount to doctor during approval
- [ ] **Finance Team Integration**:
  - Auto-assignment to Finance team after doctor approval
  - COD orders: Generate bank details collection form
  - Prepaid orders: Auto-process refund simulation
  - Handle undelivered order scenarios
- [ ] **API Endpoints**:
  - GET `/refund/calculate/:userId` - Calculate eligible refund amount
  - POST `/finance/process/:ticketId` - Simulate finance processing
  - GET `/finance/transactions/:userId` - Get transaction history

#### 4.2 Complete Workflow Integration (3 hours)
- [ ] **End-to-End Flow Implementation**:
  - Eligibility check → Category assignment → Auto-routing
  - Category A: User → Eligibility → Doctor → Finance → Refund
  - Category B: User → Complaints → (Optional Doctor) → Decision → Refund/Rejection
- [ ] **Communication Automation**:
  - Auto-trigger appropriate WhatsApp templates based on workflow stage
  - Handle call attempt sequences with 15-minute intervals
  - Send slot reminders 30 minutes before scheduled calls
- [ ] **Status Management**:
  - Real-time ticket status updates throughout the workflow
  - Integration between all modules for seamless flow
- [ ] **Error Handling**: Basic validation and error responses

### Phase 5: Demo Preparation (Day 2 - Sunday Evening)
**Priority: MEDIUM** 

#### 5.1 Documentation & Testing (2 hours)
- [ ] README with setup instructions
- [ ] API documentation (basic Swagger or markdown)
- [ ] Postman collection for demo
- [ ] Test different scenarios manually

#### 5.2 Demo Scenarios Setup (2 hours)
- [ ] **Category A Scenarios (Eligible Users)**:
  - Scenario A1: 5-month treatment, all criteria met → Doctor approves
  - Scenario A2: 8-month treatment, all criteria met → Doctor rejects (needs extra treatment)
  - Scenario A3: 12-month treatment, COD orders → Approved, bank details required
  - Scenario A4: Previous rejection, trying again within 45 days
- [ ] **Category B Scenarios (Ineligible Users)**:
  - Scenario B1: Missing kit purchases → Complaints team review
  - Scenario B2: Insufficient coach calls → Complaints team provides free kit
  - Scenario B3: Ticket raised after 30-day window → Complaints team rejection
  - Scenario B4: Previous refund already received → Complaints team rejection
- [ ] **Edge Cases**:
  - Undelivered orders in progress
  - Mixed COD/Prepaid transaction history
  - Customer threatening legal action → Special escalation
- [ ] Pre-populated realistic data for each scenario

## 🛠 Technical Implementation Details

### Data Storage & Persistence Strategy
- **PostgreSQL Database**: All entities persisted in DB
- **Dockerized DB**: Local development and demo via Docker Compose
- **ORM (TypeORM/Prisma)**: For models, migrations, and queries
- **Seed Data**: Inserted via migration or script for demo scenarios
- **Data Relationships**: User → Orders → CoachCalls → Tickets → Communications → RefundCalculations

### Stub Services Implementation
```typescript
// WhatsApp Template Stub
async sendWhatsAppTemplate(to: string, templateType: string, data: any) {
  const templates = {
    TICKET_CREATED: `Hi ${data.name}, We have logged ticket ${data.ticketId} for your Money Back request. Doctor assigned. TAT: ${data.tat}. Slot: ${data.slot}`,
    CALL_REMINDER: `Greetings from Traya! You will receive a call from our doctor in 30 minutes for ticket ${data.ticketId}`,
    CALL_MISSED_1: `We called you for ticket ${data.ticketId} but couldn't connect. Will try again in 15 minutes`,
    CALL_MISSED_2: `Second attempt for ticket ${data.ticketId}. Please book a new slot or call our support`,
    REFUND_APPROVED: `Good news! Your refund of ₹${data.amount} for ticket ${data.ticketId} has been approved`,
    REFUND_REJECTED: `Your refund request ${data.ticketId} has been reviewed. Reason: ${data.reason}`
  };
  console.log(`[WhatsApp] To: ${to}`);
  console.log(`[Template: ${templateType}] ${templates[templateType]}`);
}

// Doctor Consultation Stub with Real Business Logic
async simulateConsultation(ticketId: string) {
  const ticket = await this.getTicket(ticketId);
  const eligibilityChecklist = await this.eligibilityService.getChecklist(ticket.userId);
  
  // Simulate doctor decision based on case complexity
  const verdicts = ['APPROVED', 'REJECTED', 'EXTRA_TREATMENT_NEEDED'];
  const rejectionReasons = [
    'Doctor suggested extra medicine or treatment',
    'Not eligible for refund',
    'Visible improvement observed'
  ];
  
  // Simulate realistic decision making
  const verdict = this.simulateVerdictLogic(eligibilityChecklist);
  const comments = this.generateDoctorComments(verdict);
  
  return { verdict, comments, eligibilityChecklist };
}

// Refund Calculation Stub
async calculateRefundAmount(userId: string) {
  const orders = await this.getDeliveredOrders(userId);
  const previousRefunds = await this.getPreviousRefunds(userId);
  
  const totalPaid = orders.reduce((sum, order) => sum + order.amount, 0);
  const totalRefunded = previousRefunds.reduce((sum, refund) => sum + refund.amount, 0);
  
  return {
    totalPaid,
    totalRefunded,
    eligibleAmount: totalPaid - totalRefunded,
    orderBreakdown: orders,
    refundHistory: previousRefunds
  };
}
```

### API Response Format
```typescript
{
  success: boolean,
  data: any,
  message: string,
  timestamp: string,
  ticketId?: string,
  category?: 'A' | 'B',
  eligibilityStatus?: {
    eligible: boolean,
    reasons: string[]
  }
}
```

## 📱 Demo Flow Implementation

### Primary API Endpoints for Demo
```typescript
// Eligibility Check
GET /eligibility/check/:userId
Response: { eligible: boolean, category: 'A'|'B', reasons: string[] }

// Create Refund Request  
POST /tickets/refund
Body: { userId, source: 'APP'|'CRM', reason }
Response: { ticketId, category, assignedTo, estimatedTAT }

// Get Ticket Status
GET /tickets/:ticketId/status
Response: { status, timeline, communications, eligibilityInfo }

// Doctor/Complaints Review
POST /doctor/consult/:ticketId
POST /complaints/review/:ticketId
Response: { verdict, comments, nextSteps }

// Refund Calculation
GET /refund/calculate/:userId
Response: { eligibleAmount, breakdown, paymentMethods }

// Finance Processing
POST /finance/process/:ticketId
Response: { processed, method, timeline, trackingInfo }
```

### Demo Flow Sequences

#### Category A Flow (Eligible User)
1. `GET /eligibility/check/user1` → Category A, eligible
2. `POST /tickets/refund` → Creates ticket, assigns to doctor
3. `POST /doctor/consult/ticket1` → Doctor reviews and approves
4. `GET /refund/calculate/user1` → Shows ₹15,000 eligible amount
5. `POST /finance/process/ticket1` → Initiates refund process
6. Check `/communications` for WhatsApp message logs

#### Category B Flow (Ineligible User)
1. `GET /eligibility/check/user2` → Category B, ineligible (reason: insufficient kits)
2. `POST /tickets/refund` → Creates ticket, assigns to complaints team
3. `POST /complaints/review/ticket2` → Agent reviews and provides free kit
4. Check `/communications` for communication timeline

#### Edge Case Flow (COD Orders)
1. `GET /eligibility/check/user3` → Category A, eligible
2. `POST /tickets/refund` → Creates ticket for COD customer
3. `POST /doctor/consult/ticket3` → Doctor approves
4. `GET /refund/calculate/user3` → Shows mixed COD/Prepaid orders
5. `POST /finance/process/ticket3` → Triggers bank details collection form

### Demo Data Scenarios
- **User 1 (Category A)**: 5-month treatment, 5 kits delivered in 4 months, 4 coach calls, ticket raised within 30 days
- **User 2 (Category A)**: 8-month treatment, all criteria met, COD + Prepaid orders, gets approved
- **User 3 (Category A)**: 12-month treatment, meets criteria but doctor finds improvement, gets rejected
- **User 4 (Category B)**: Only 3 kits purchased out of 5, insufficient coach calls (2/3), ineligible
- **User 5 (Category B)**: Ticket raised after 45 days of last kit order, ineligible
- **User 6 (Category B)**: Previous refund already received, ineligible
- **User 7 (Edge Case)**: Has undelivered active order, special handling required
- **User 8 (Legal Threat)**: Customer threatens legal action, escalated to complaints team

## ⚠️ Constraints & Assumptions

### Time Constraints
- **48 hours total development time**
- **Focus on core workflow demonstration**
- **No real external integrations**
- **Prioritize business logic accuracy over UI polish**

### Technical Constraints
- In-memory storage with structured data relationships
- Template-based communication stubs with realistic messaging
- Comprehensive eligibility engine with actual business rules
- Minimal error handling (basic validation only)
- No authentication/authorization for demo simplicity

### Demo Requirements
- All Category A and Category B workflows must be functional
- Clear console logging showing WhatsApp/SMS message content
- Realistic eligibility scenarios demonstrating edge cases
- Postman collection with pre-configured test scenarios
- README with step-by-step demo instructions

## 🚫 Out of Scope for MVP

- Actual WhatsApp Business API integration
- Real SMS gateway integration
- Payment gateway integration for refund processing
- Advanced error handling and validation
- User authentication and role-based access control
- Unit and integration tests (due to time constraint)
- Production-ready logging and monitoring
- Environment-based configuration (beyond .env for DB)
- AI/LLM integration for ticket summarization
- Real-time slot booking system
- Email template rendering engine
- Advanced refund calculation algorithms
- Multi-language support

## 📊 Success Criteria


### Must Have (Demo Ready)
- [ ] All Category A and Category B workflows implemented and tested
- [ ] Comprehensive eligibility engine with accurate business rules
- [ ] Template-based communication system with realistic messages
- [ ] Complete refund calculation logic with transaction breakdown
- [ ] Doctor and Complaints team simulation with proper decision trees
- [ ] Finance module integration for refund processing
- [ ] Database integration (PostgreSQL) with Docker Compose
- [ ] ORM-based models, migrations, and queries
- [ ] Postman collection with all demo scenarios
- [ ] Clear console logging demonstrating complete workflow
- [ ] Detailed README with setup and demo instructions (including Docker)

### Nice to Have
- [ ] Simple web interface for easier demonstration
- [ ] Enhanced error messages with user-friendly descriptions
- [ ] More sophisticated doctor verdict simulation
- [ ] Additional edge case scenarios
- [ ] Basic API documentation with Swagger
- [ ] Data export functionality for demo analysis

## 🚀 Deployment Strategy (For Demo)


### Local Development
- `docker-compose up` to start both DB and app
- `npm run start:dev` for development (if running app outside Docker)
- Port 3000 default for app, 5432 for DB
- Console logging for all operations


### Demo Presentation Strategy
- **Pre-loaded Sample Data in DB**: 8 users with different eligibility scenarios
- **Step-by-Step Workflow**: Demonstrate both Category A and Category B flows
- **Communication Logging**: Show WhatsApp templates being triggered in console
- **Business Logic Validation**: Demonstrate eligibility engine with various edge cases
- **Refund Calculations**: Show realistic refund amounts with transaction breakdowns
- **Error Scenarios**: Demonstrate ineligibility reasons and appropriate messaging
- **Showcase Docker Compose setup for local demo**

## 📋 Final Checklist (Monday Morning)

### Technical Implementation
- [ ] All 8 core modules implemented and integrated
- [ ] Eligibility engine with comprehensive business rules tested
- [ ] Category A workflow (Doctor route) fully functional
- [ ] Category B workflow (Complaints route) fully functional
- [ ] Communication templates implemented and logging correctly
- [ ] Refund calculation logic working with transaction analysis
- [ ] Finance module integration complete

### Demo Readiness
- [ ] All 8 demo user scenarios tested and verified
- [ ] Postman collection with Category A and Category B flows ready
- [ ] Console logging shows realistic WhatsApp/SMS messages
- [ ] README documentation with clear setup instructions
- [ ] API endpoints documented with request/response examples
- [ ] Demo script prepared for presentation

### Quality Assurance
- [ ] Edge cases tested (COD orders, previous refunds, legal threats)
- [ ] Error handling for invalid requests implemented
- [ ] Data consistency verified across all modules
- [ ] Project can be cloned and run without issues
- [ ] All stubbed services demonstrate realistic behavior

---

**Remember:** This is a **demo project** focused on **showcasing the workflow**. Prioritize **working functionality** over **perfect code** given the tight timeline. The goal is to demonstrate understanding of the business flow and NestJS architecture.
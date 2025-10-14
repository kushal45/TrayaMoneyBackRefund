
# Money Back Refund Backend – MVP

**Demo Backend for Money Back Refund Workflow**

---

## 🚀 Project Overview

This backend system demonstrates a complete money-back refund workflow for a D2C health brand. It is designed for demo/assignment purposes, focusing on business logic, realistic flows, and clear API contracts. All external integrations (WhatsApp, SMS, Email, Payment Gateway) are stubbed for local development.

**Tech Stack:**
- NestJS (TypeScript)
- PostgreSQL (Dockerized)
- TypeORM ORM

---

## 📦 Architecture & Modules

```
src/
├── app.module.ts
├── main.ts
├── users/           # User management
├── orders/          # Order management
├── tickets/         # Refund ticketing
├── eligibility/     # Eligibility engine
├── communications/  # WhatsApp/SMS/Email stubs
├── doctor/          # Doctor workflow
├── complaints/      # Complaints team workflow
├── finance/         # Refund calculation & finance
├── common/          # Enums, interfaces, constants
├── database/        # DB config & migrations
└── docker-compose.yml         # Docker Compose
```

---

## 🛠️ Setup & Running Locally

### Prerequisites
- Node.js v18+
- Docker & Docker Compose


### 1. Clone & Install
```bash
git clone <repo-url>
cd HealthService
npm install
```

### 2. Environment Setup
Copy the example environment file to create your local environment config:
```bash
cp .env.example .env
```
Edit `.env` as needed for your local setup (DB credentials, ports, etc). you can keep defaults for local dev.

### 2. Start container (Docker)
```bash
docker-compose up -d
# This starts PostgreSQL on port 5432
```
### In order to stop the container
```bash 

docker-compose down
```

### In order to only build the container without cache
```bash
docker-compose build --no-cache
```

### 3. Seed Demo Data
```bash
docker-compose exec app npm run seed
> Demo users, orders, and tickets are seeded automatically on first run (see migrations/seeders).




---

## 🧩 Core Use Cases & API Endpoints

### 1. **Eligibility Check**
- `GET /eligibility/check/:userId`
  - Returns: `{ eligible: boolean, category: 'A'|'B', reasons: string[] }`

### 2. **Create Refund Request**
- `POST /tickets/refund`
  - Body: `{ userId, source: 'APP'|'CRM', reason }`
  - Returns: `{ ticketId, category, assignedTo, estimatedTAT }`

### 3. **Get Ticket Status**
- `GET /tickets/:ticketId/status`
  - Returns: `{ status, timeline, communications, eligibilityInfo }`


### 4. **Doctor Endpoints**

- **POST `/doctor/consult/:ticketId`**
  - **Description:** Simulate a doctor consultation for a ticket (Category A flow).
  - **Request Body Example:**
    ```json
    {
      "verdict": "APPROVED", // or "REJECTED", "EXTRA_TREATMENT_NEEDED"
      "comments": "Patient eligible for refund. All criteria met.",
      "freeKitOffer": {
        "kitCount": 1,
        "reason": "Doctor prescribed extra kit for 5-month case"
      }
    }
    ```
  - **Response Example:**
    ```json
    {
      "success": true,
      "data": {
        "verdict": "APPROVED",
        "comments": "Patient eligible for refund. All criteria met.",
        "nextSteps": [
          "Ticket assigned to Finance for refund processing",
          "WhatsApp notification sent to user"
        ],
        "freeKitOffer": {
          "kitCount": 1,
          "reason": "Doctor prescribed extra kit for 5-month case"
        }
      },
      "message": "Consultation completed",
      "timestamp": "2025-10-14T12:34:56.789Z",
      "ticketId": "..."
    }
    ```

### 5. **Complaints Endpoints**

- **POST `/complaints/review/:ticketId`**
  - **Description:** Simulate a complaints team review for a ticket (Category B flow).
  - **Request Body Example:**
    ```json
    {
      "decision": "APPROVE_REFUND", // or "REJECT", "PROVIDE_FREE_KIT", "SCHEDULE_DOCTOR_CONSULT"
      "comments": "User ineligible due to insufficient kits, but offering free kit as goodwill.",
      "freeKitOffer": {
        "kitCount": 1,
        "reason": "Complaints team goodwill offer"
      },
      "escalationReason": "LEGAL_THREAT" // optional, for escalations
    }
    ```
  - **Response Example:**
    ```json
    {
      "success": true,
      "data": {
        "decision": "PROVIDE_FREE_KIT",
        "comments": "User ineligible due to insufficient kits, but offering free kit as goodwill.",
        "nextSteps": [
          "Free kit order placed",
          "WhatsApp notification sent to user"
        ],
        "freeKitOffer": {
          "kitCount": 1,
          "reason": "Complaints team goodwill offer"
        },
        "escalationReason": "LEGAL_THREAT"
      },
      "message": "Complaints review completed",
      "timestamp": "2025-10-14T12:34:56.789Z",
      "ticketId": "..."
    }
    ```

---

### 5. **Refund Calculation**
- `GET /refund/calculate/:userId`
  - Returns: `{ eligibleAmount, breakdown, paymentMethods }`

### 6. **Finance Processing**
- `POST /finance/process/:ticketId`
  - Returns: `{ processed, method, timeline, trackingInfo }`

### 7. **Communications Log**
- `GET /communications`
- `GET /communications/:ticketId`

---

## 📝 Demo Scenarios

### Category A (Eligible)
- 5-month treatment, all criteria met → Doctor approves
- 8-month treatment, all criteria met → Doctor rejects (needs extra treatment)
- 12-month treatment, COD orders → Approved, bank details required
- Previous rejection, retry within 45 days

### Category B (Ineligible)
- Missing kit purchases → Complaints review
- Insufficient coach calls → Free kit offered
- Ticket raised after 30-day window → Rejection
- Previous refund already received → Rejection

### Edge Cases
- Undelivered orders in progress
- Mixed COD/Prepaid transaction history
- Legal threat escalation

---

## 🏗️ Technical Details

- **PostgreSQL**: All entities persisted, Dockerized for local dev
- **TypeORM**: Models, migrations, and queries
- **Seed Data**: 8 demo users with realistic scenarios
- **Stubbed Services**: WhatsApp, SMS, Email, Payment Gateway
- **Comprehensive Eligibility Engine**: Real business rules
- **Template-based Communication**: Realistic WhatsApp/SMS/email logs
- **Clear API Contracts**: DTOs with validation

---

## 🧪 Testing & Demo

### 1. Postman Collection
- Import `docs/HealthService_Phase4_Postman_Collection.json` for ready-to-run demo flows

### 2. Console Logging
- All WhatsApp/SMS/Email stubs log to console for demo visibility

### 3. Manual Testing
- Use Postman or curl to walk through Category A/B and edge case flows

---

## 📝 API Response Format

```json
{
  "success": true,
  "data": { ... },
  "message": "...",
  "timestamp": "...",
  "ticketId": "...",
  "category": "A" | "B",
  "eligibilityStatus": {
    "eligible": true,
    "reasons": ["..."]
  }
}
```

---

## 🛡️ Constraints & Assumptions


- No real external integrations (all stubs)
- Prioritize business logic and flow over UI
- Minimal error handling (basic validation)
- No authentication/authorization (for demo)

---

## 📋 Final Checklist

- [x] All Category A/B flows implemented
- [x] Eligibility engine with business rules
- [x] Template-based communication system
- [x] Refund calculation logic with transaction analysis
- [x] Doctor/Complaints simulation with decision trees
- [x] Finance module integration
- [x] Docker Compose for DB/app
- [x] ORM models, migrations, queries
- [x] Postman collection for demo
- [x] Console logging for all comms
- [x] README with setup/demo instructions
- [x] API docs with request/response examples

---

## Contributing

PRs welcome! For major changes, open an issue first to discuss what you’d like to change.

---

## 📄 License

MIT

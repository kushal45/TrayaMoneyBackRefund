

# Money Back Refund Flow — Demo PRD

**Objective**
Build a local demo system for money-back refund Backend workflow, with stubs for WhatsApp call, Doctor consultation, and SMS. Minimum scope for quick delivery.

## Scope \& Key Features

- **Eligibility Engine (Stubbed)**
    - Hardcoded/config eligibility logic (kits purchased, calls made).
    - Demo user data stored locally.
- **Ticketing Flow (Backend Stubs)**
    - Endpoint/CLI to create refund ticket (returns ID, eligibility, reason).
    - CRUD for tickets (in-memory/file).
- **Communication Stubs**
    - **WhatsApp Stub:** log/print dummy WhatsApp messages.
    - **Doctor Call Stub:** simulate doctor verdict (random/sample) + log comments.
    - **SMS Stub:** log/print dummy SMS messages.
- **Minimal UI (Optional)**
    - CLI or simple local web interface (optional).


## Demo Flow (Happy Path)

1. User submits refund request (CLI, API, UI).
2. System checks eligibility.
    - Eligible: assigns doctor, sends WhatsApp welcome.
    - Not eligible: shows reason.
3. Doctor stub simulates verdict and comments.
    - Verdict sent via WhatsApp/SMS stub.
4. Refund accepted: confirmation logged, ticket marked resolved.
5. Refund rejected: reason logged, ticket marked closed.

## Main Entities \& Sample Data Model

- **User:** `id`, `name`, `kitsPurchased`, `callsWithCoach`, `lastKitPurchaseDate`
- **Ticket:** `id`, `userId`, `status`, `eligibility`, `createdAt`, `doctorVerdict`, `comments`
- **CommunicationLog:** `type` ("WhatsApp"/"SMS"), `to`, `message`, `timestamp`


## Minimum Scope

- Stubbed eligibility engine (sample/demo data).
- Ticket endpoints: create, read, update, close (in-memory/file).
- WhatsApp and SMS stubs.
- Doctor verdict simulation stub.
- README with instructions.


## Stretch Goals (Optional)

- Separate UI flows for eligible/ineligible.
- CRUD for users/tickets via UI.
- Refund calculation/validation logic.


## Design Principles

- In-memory/local files only; no real integrations.
- Console/file logging for all stubs.
- Minimal error handling.
- Hardcoded sample data.
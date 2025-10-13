# Design Patterns Used (Onboarding Guide)

Purpose
- Give new contributors a clear mental model of the architecture.
- Show where each pattern lives and how to extend it safely.

Last updated: 2025-10-13

Architectural style
- NestJS modular architecture (controllers → services → repositories).
- Strong typing with DTOs and validation.
- TypeORM for data access and transactions.
- Event-driven workflow orchestration.

---

1) Dependency Injection (Inversion of Control)
- What: Providers injected into constructors, fully managed by Nest’s IoC.
- Where:
  - All services annotated with @Injectable()
  - Repositories via @InjectRepository(Entity)
  - Examples:
    - src/tickets/tickets.service.ts
    - src/finance/refund-calculation.service.ts
    - src/workflow/orchestrator/workflow-orchestrator.ts (orchestrator + commands)
    - src/doctor/doctor.service.ts, src/complaints/complaints.service.ts, src/communications/communications.service.ts
- Why: Testability, decoupling, explicit dependencies.
- How to extend: Add your service as @Injectable(), export via module, inject where needed.

2) Repository Pattern (TypeORM)
- What: Encapsulated persistence per aggregate (Entity Repositories).
- Where:
  - @InjectRepository(Ticket/User/RefundCalculation/…)
  - src/tickets/tickets.service.ts
  - src/finance/refund-calculation.service.ts
- Why: Separates domain logic from persistence.
- How to extend: Add entity, expose repository via module, inject into your service.

3) Unit of Work (implicit via TypeORM)
- What: Transactional unit across multiple operations.
- Where:
  - TypeORM transactions (QueryRunner) and implicit unit of work in repositories.
  - Observable in logs (START TRANSACTION/COMMIT).
- Why: Atomicity for multi-step writes.
- How to extend: Wrap multi-entity updates in a transaction when needed.

4) Command Pattern (Workflow)
- What: Each workflow step is a command with a common interface.
- Where:
  - src/workflow/orchestrator/workflow-orchestrator.ts
    - Abstract: WorkflowCommand (adds metadata hook)
    - Concrete: StartWorkflowCommand, CategoryAssignmentCommand, DoctorAssignmentCommand,
      ComplaintsAssignmentCommand, DoctorConsultationCommand, ComplaintsReviewCommand,
      FinanceProcessingCommand
- Why: Isolated steps, easy composition, single responsibility per step.
- How to extend: Create a new command implementing WorkflowCommand, register in orchestrator’s commandMap, add transition in state machine.

5) State Machine (Workflow Orchestration)
- What: Explicit WorkflowState + WorkflowEvent drive transitions.
- Where:
  - src/workflow/state-machine/workflow-state-machine.ts (transition rules)
  - src/workflow/orchestrator/workflow-orchestrator.ts (processEvent, getNextAutomaticEvent)
- Why: Predictable, testable long-running processes.
- How to extend: Add new state/event; update canTransition/transition + orchestrator mapping.

6) Mediator (Orchestrator as Coordinator)
- What: Orchestrator coordinates Doctor, Complaints, Finance, Communications, Tickets without tight coupling.
- Where:
  - src/workflow/orchestrator/workflow-orchestrator.ts
- Why: Centralizes cross-module coordination; modules don’t know about each other.
- How to extend: Add services as dependencies in the orchestrator/commands; keep modules unaware of siblings.

7) Builder Pattern (Eligibility)
- What: Complex EligibilityAssessment built step-by-step from rules and inputs.
- Where:
  - src/eligibility/builders/eligibility-assessment.builder.ts
- Why: Clean assembly of a complex result object.
- How to extend: Add builder steps or helpers; keep object construction in the builder.

8) Strategy-like Rules (Eligibility Rules Engine)
- What: Rule set with weights/criticality applied to inputs (each rule acts like a strategy).
- Where:
  - src/eligibility (rule metadata, application in builder/service)
  - getRuleMetadata(), rule weights, criticality flags
- Why: Pluggable business logic; tune rules without rewriting pipelines.
- How to extend: Add/edit rule metadata and their evaluation logic.

9) DTO + Validation (Boundary Protection)
- What: DTOs constrain and validate request shapes using class-validator.
- Where:
  - src/complaints/dto/complaints-review.dto.ts (ComplaintsReviewInputDto, FreeKitOfferDto)
  - src/doctor/dto/doctor-consultation.dto.ts
  - src/communications/dto/notification.dto.ts
  - src/finance/dto/*.ts (where present)
- Why: Strong contracts, predictable validation errors, secure boundaries.
- How to extend: Add DTOs with decorators; keep optional vs required explicit.

10) Facade-like Controllers
- What: Controllers expose a clean HTTP API, delegating to services.
- Where:
  - src/**/**/*.controller.ts (tickets, finance, eligibility, doctor, communications, complaints)
- Why: Transport/presentation separated from domain logic.
- How to extend: Keep controllers thin; push business logic into services.

11) Observer / Event-Driven (Domain Events)
- What: EventEmitter2 for workflow lifecycle events.
- Where:
  - src/workflow/orchestrator/workflow-orchestrator.ts
    - Emits: workflow.started, workflow.state.changed, workflow.error
- Why: Loose coupling with listeners (logging, metrics, side effects).
- How to extend: Subscribe to events in a separate provider; avoid business logic in listeners unless idempotent.

12) Template Method (lightweight via Command Base)
- What: WorkflowCommand base provides a shared “hook” to addExecutionMetadata.
- Where:
  - src/workflow/orchestrator/workflow-orchestrator.ts (WorkflowCommand.addExecutionMetadata)
- Why: Enforces consistent metadata stamping across commands.
- How to extend: Keep common behavior in the abstract; override execute in concrete commands.

13) Aggregator / Pipeline (Refund Calculation)
- What: Aggregates orders, previous refunds, policy rules into a calculation artifact.
- Where:
  - src/finance/refund-calculation.service.ts
- Why: Stepwise enrichment → single coherent output for Finance.
- How to extend: Add steps/providers that contribute to the calculation; preserve idempotency.

14) Enums as Value Objects
- What: Domain enums encode allowed states/categories/assignees/verdicts.
- Where:
  - src/common/enums (TicketCategory, AssignedTo, etc.)
  - src/common/interfaces/consultation.interface.ts (ComplaintsDecision, EscalationReason, SpecialCaseType, ConsultationType)
- Why: Enforces domain vocabulary and invariants at compile time.
- How to extend: Add enums carefully; update validation and transitions.

---

Pattern → Quick Map (by file)
- Orchestrator = Command + State Machine + Mediator + Observer
  - src/workflow/orchestrator/workflow-orchestrator.ts
  - src/workflow/state-machine/workflow-state-machine.ts
- Eligibility = Builder + Strategy-like Rules
  - src/eligibility/builders/eligibility-assessment.builder.ts
  - src/eligibility/*
- Persistence = Repository + Unit of Work
  - src/tickets/tickets.service.ts
  - src/finance/refund-calculation.service.ts
- Boundary = DTO + Validation
  - src/complaints/dto/complaints-review.dto.ts
  - src/doctor/dto/doctor-consultation.dto.ts
  - src/communications/dto/notification.dto.ts
- Controllers = Facade
  - src/**/**/*.controller.ts

---

Extensibility Guide (safe changes)
- New workflow step: implement WorkflowCommand, register in commandMap, add state + transition, write spec.
- New eligibility rule: add rule metadata + evaluation; update builder tests.
- New finance calc input: add to RefundCalculationService pipeline; update DTO/validation; add migration if persisted.
- New communication template: add enum + DTO + service sender; seed communication_logs if needed.
- New ticket status transition: update state machine + controller/service; adjust tests.

Gotchas
- Keep orchestrator transitions idempotent and guarded (avoid infinite auto-advance).
- Align DTOs with class-validator; tests and Postman bodies must match exactly.
- Use injected repositories (avoid global getRepository to prevent ConnectionNotFound).
- Use real UUIDs for FKs (e.g., ticketId in communication_logs).

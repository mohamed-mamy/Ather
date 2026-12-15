# ATHER — Database Structure & Index Documentation

**Database Engine:** MongoDB Atlas (accessed via Mongoose in `backend/src/modules/`)  
**Specification Basis:** [docs/cahier_charge.md](cahier_charge.md) §9, [docs/architecture.md](architecture.md) §8, [docs/decisions.md](decisions.md)

---

## 1. Logical Data Model & Ownership Hierarchy

```text
Users (1) ── (*) AuthSessions (TTL)
          ── (*) PasswordResetTokens (TTL, SHA-256 hashed)
          ── (*) Experiments (1) ── (*) Explanations (live editable versions)
                                 ── (*) ExperimentRuns (immutable snapshots per run)
                                          ├── (*) Simulations  (1 per explanation × learner)
                                          ├── (*) Assessments  (1 per explanation × learner)
                                          └── (0..1) Reports   (1 per Completed run)

VirtualLearners (*) ── (*) Experiments (selectedLearners references; snapshotted per run)
```

### Core Integrity Guarantees
1. **Owner-scoped authorization:** Every experiment belongs to `Experiments.userId`. Access to explanations, runs, simulations, assessments, and reports is resolved through the parent experiment; unauthorized IDs return `404 NOT_FOUND`.
2. **Immutable run snapshots:** Starting a run copies the experiment metadata, every saved explanation, and every selected virtual learner into `ExperimentRuns`. Subsequent edits to live `Explanations` or `Experiments` increment versions without altering historical runs, simulations, assessments, or reports.
3. **Strict pair isolation:** Both `Simulations` and `Assessments` enforce unique compound indexes on `{ experimentRunId: 1, explanationId: 1, learnerId: 1 }` so each `(explanation, learner)` pair starts from a clean reset baseline with zero cross-explanation carryover.
4. **No unsourced catalogue seeding:** `VirtualLearners` is populated only from approved `ressources/` content (currently absent; synthetic fixtures exist only in ephemeral automated test databases).

---

## 2. Core Collections (8 Required + 2 Auth Support)

### 2.1 `Users` (`backend/src/modules/users/user.model.js`)
- **Fields:** `_id`, `fullName`, `email` (lowercased, trimmed), `passwordHash` (bcrypt, never returned in DTOs), optional `subject`, `specialization`, and `educationLevel` (may be completed in profile settings), `createdAt`, `updatedAt`.
- **Indexes:** `{ email: 1 }` (`unique: true`).

### 2.2 `AuthSessions` (`backend/src/modules/auth/auth-session.model.js`)
- **Fields:** `_id`, `userId` (ref `User`), `jti` (JWT ID), `expiresAt`, `revokedAt` (nullable Date), `createdAt`, `updatedAt`.
- **Indexes:** `{ jti: 1 }` (`unique: true`), `{ userId: 1, revokedAt: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index).

### 2.3 `PasswordResetTokens` (`backend/src/modules/auth/password-reset-token.model.js`)
- **Fields:** `_id`, `userId` (ref `User`), `tokenHash` (SHA-256 hex digest only; plaintext never stored), `expiresAt`, `usedAt` (nullable Date), `createdAt`.
- **Indexes:** `{ tokenHash: 1 }` (`unique: true`), `{ userId: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index).

### 2.4 `VirtualLearners` (`backend/src/modules/learners/virtual-learner.model.js`)
- **Fields:** `_id`, `name`, `avatar`, `description`, `cognitiveProfile`, `initialKnowledge`, `strengths[]`, `weaknesses[]`, `commonMisconceptions[]`, `learningBehavior`, `responsePatterns`, `isActive`, `createdAt`, `updatedAt`.
- **Indexes:** `{ isActive: 1, name: 1 }`.
- **Stability rule:** Core profile fields never mutate during runs or across explanations.
- **V2 additive:** `translations` (Mixed, default `{}`), e.g. `translations.ar.{name, description, cognitiveProfile, …}`. Read responses are localized by `Accept-Language`; run learner snapshots are frozen in the experiment language.

### 2.5 `Experiments` (`backend/src/modules/experiments/experiment.model.js`)
- **Fields:** `_id`, `userId` (ref `User`), `title`, `subject`, `educationLevel`, `concept`, `description`, `learningObjectives[]`, `prerequisites[]`, `selectedLearners[]` (ObjectIds ref `VirtualLearner`), `status` (`Draft` | `Ready` | `Initializing` | `Simulating` | `Assessing` | `Analyzing` | `Completed` | `Failed`), `explanationCount`, `lastRunAt`, `latestRunId` (additive optional), `latestCompletedRunId` (additive optional), `createdAt`, `updatedAt`.
- **Indexes:** `{ userId: 1, updatedAt: -1 }`, `{ userId: 1, createdAt: -1 }`, `{ userId: 1, status: 1 }`, `{ userId: 1, subject: 1, educationLevel: 1 }`.
- **V2 additive:** `language` (`ar` | `en`, optional). Experiments created before the field existed have no value; the API infers it from the experiment's text (Arabic vs Latin script) without a migration. Each run freezes it in `experimentSnapshot.language`, and every AI-generated record stores it in `generationMetadata.language`.

### 2.6 `Explanations` (`backend/src/modules/explanations/explanation.model.js`)
- **Fields:** `_id`, `experimentId` (ref `Experiment`), `title`, `content`, `examples[]`, `analogies[]`, `teachingMethod`, `sequence`, `version` (auto-incremented on edits), `createdAt`, `updatedAt`.
- **Indexes:** `{ experimentId: 1, sequence: 1, createdAt: 1 }`, `{ experimentId: 1, createdAt: 1 }`, V2: `{ 'derivedFrom.explanationId': 1 }`.
- **V2 additive fields (backward compatible, defaults apply to existing documents without migration):** `revision` (default `1`), `derivedFrom { explanationId, version, runId }` (default `null`), `changeSummary` (default `''`). Set only by `POST /explanations/:id/revisions`; the source document is never modified.
- **Constraint:** No fixed maximum explanation count per experiment.

### 2.7 `ExperimentRuns` (`backend/src/modules/runs/experiment-run.model.js`)
- **Fields:** `_id`, `experimentId` (ref `Experiment`), `runNumber` (monotonic per experiment), `experimentSnapshot`, `explanationSnapshots[]`, `learnerSnapshots[]`, `status` (`Ready` | `Initializing` | `Simulating` | `Assessing` | `Analyzing` | `Completed` | `Failed`), `currentStage`, `startedAt`, `completedAt`, `errorCode`, `errorDetails` (safe client summary only), `conceptAnalysis` (Stage 1 output + SHA-256 `cacheKey` + generation metadata), `assessmentBlueprints` (Stage 4 comparable question sets per explanation), `stageCheckpoints` (`initializingCompletedAt`, `simulatingCompletedAt`, `assessmentBlueprintsCompletedAt`, `assessingCompletedAt`, `analyzingCompletedAt`, `failedStage`, `attemptCount`, `lastAttemptAt`), `workerLease` (`workerId`, `lockedAt`, `expiresAt`), `createdAt`, `updatedAt`.
- **Indexes:**
  - `{ experimentId: 1, runNumber: -1 }` (`unique: true`)
  - `{ experimentId: 1, status: 1 }`
  - `{ status: 1, 'workerLease.expiresAt': 1 }` (worker claim & crash-lease recovery)
  - `{ 'conceptAnalysis.cacheKey': 1 }` (safe Stage 1 exact-match reuse)
  - `uniq_active_run_per_experiment`: partial unique `{ experimentId: 1 }` where `status` ∈ `['Ready', 'Initializing', 'Simulating', 'Assessing', 'Analyzing']`.

### 2.8 `Simulations` (`backend/src/modules/simulations/simulation.model.js`)
- **Fields:** `_id`, `experimentRunId` (ref `ExperimentRun`), `explanationId`, `learnerId`, `status` (`Pending` | `Running` | `Completed` | `Failed`), `initialState` (reset baseline + fixed learner traits + `baselineReset: true` + `priorExplanationExposure: false`), `learningProcess[]`, `understoodConcepts[]`, `misunderstoodConcepts[]`, `misconceptions[]`, `simulationOutput` (`errorsMade`, `keyIdeaUnderstanding`, `ideaConnections`, `theoryToApplicationTransition`, `groundedRationale`), `generationMetadata` (`provider`, `model`, `promptVersion`, `generationSettings`, `usage`), `errorCode`, `errorDetails`, `startedAt`, `completedAt`, `createdAt`, `updatedAt`.
- **Indexes:**
  - `uniq_simulation_per_run_explanation_learner`: `{ experimentRunId: 1, explanationId: 1, learnerId: 1 }` (`unique: true`)
  - `{ experimentRunId: 1, status: 1 }`.

### 2.9 `Assessments` (`backend/src/modules/assessments/assessment.model.js`)
- **Fields:** `_id`, `experimentRunId` (ref `ExperimentRun`), `explanationId`, `learnerId`, `simulationId` (ref `Simulation`), `status` (`Pending` | `QuestionsReady` | `Answered` | `Completed` | `Failed`), `questions[]` (`questionId`, `type` across 6 specified types, `objective`, `difficulty`, `prompt`, `expectedFocus`), `answers[]` (constrained to simulation state), `scores` (`overall`, `answerCorrectness`, `conceptualUnderstanding`, `applicationCorrectness`, `reasoningQuality`, `conceptDistinction`, `transferScore`, `perQuestion[]`), `evaluationCriteria`, `feedback` (`summary`, `strengths`, `weaknesses`, `misconceptionNotes`, `groundedRationale`), `generationMetadata` (`questionGeneration`, `answerSimulation`, `grading`), `errorCode`, `errorDetails`, `startedAt`, `completedAt`, `createdAt`, `updatedAt`.
- **Indexes:**
  - `uniq_assessment_per_run_explanation_learner`: `{ experimentRunId: 1, explanationId: 1, learnerId: 1 }` (`unique: true`)
  - `{ experimentRunId: 1, status: 1 }`.

### 2.10 `Reports` (`backend/src/modules/reports/report.model.js`)
- **Fields:** `_id`, `experimentRunId` (ref `ExperimentRun`), `experimentId` (ref `Experiment`), `runNumber`, `experimentTitle`, `concept`, `subject`, `educationLevel`, `overallResults`, `explanationComparisons[]`, `explanationAnalyses[]`, `learnerComparisons[]`, `strengths[]`, `weaknesses[]`, `insights[]`, `recommendations[]`, `scientificCaveat`, `generationMetadata`, `generatedAt`, `createdAt`, `updatedAt`.
- **Indexes:**
  - `uniq_report_per_run`: `{ experimentRunId: 1 }` (`unique: true`)
  - `{ experimentId: 1, generatedAt: -1 }`.

---

## 3. Deletion, Retention & Backup Policy Status

- **Current Deletion Policy (`P2-DEC-01` / `P6-DEC-04`):** `DELETE /api/v1/experiments/:id` deletes owned unstarted `Draft` experiments (`status === 'Draft'` and `lastRunAt === null`) along with their pre-run `Explanations`. Started, running, failed, or completed experiments return `409 INVALID_STATE` to preserve historical run evidence until a destructive retention/cascade policy is approved by the product owner.
- **MongoDB Atlas Backups & Restore:** Production Atlas continuous/snapshot backup tier, retention window, and RTO/RPO targets must be selected and rehearsed against an isolated staging cluster before production launch (see [docs/operations-runbook.md](operations-runbook.md)).

# ATHER ? API Contract

**Phase:** 2 ? API Contract  
**Version:** 1.0 (contract baseline)  
**Base path:** `/api/v1`  
**Companion:** [`architecture.md`](architecture.md)  
**Source of product requirements:** `cahier_charge.md` (Version 1.0)

This document defines the HTTP boundary between the React + Vite client and the Node.js + Express backend. All AI-provider calls remain server-side. The contract covers teacher accounts, teacher-owned experiments and explanations, virtual learners, run execution, results, reports, and AI assistance.

No resource-sourced services, documents, links, assessment questions, decisions, or expert messages are defined here because `ressources/` and `Ressources.md` are absent from the workspace. No endpoints for such content are invented.

## 1. Conventions

### 1.1 Transport and versioning

- Production traffic uses HTTPS. The backend mounts endpoints under `/api/v1`.
- Requests and JSON responses use UTF-8 and `Content-Type: application/json`, except where noted.
- Timestamps are ISO 8601 UTC strings. Identifiers are MongoDB ObjectId strings.
- The frontend must not call Grok or any AI provider directly.

### 1.2 Authentication and authorization

- `POST /auth/register`, `POST /auth/login`, and the password recovery endpoints are public.
- Other endpoints require the authenticated teacher credential returned by login:

```http
Authorization: Bearer <credential>
```

- Logout revokes the current credential. Credential format, expiry, refresh, and session storage are implementation details not selected by `cahier_charge.md`; see Open Questions.
- There is one application actor in this contract: the teacher. Virtual learners are data records, not authenticated users or roles.
- Every operation on an experiment, explanation, run, result, or report must enforce ownership through its parent experiment. Return `404 NOT_FOUND` for inaccessible owned resources to avoid disclosing another teacher's records.
- Learner catalogue reads are available to authenticated teachers. No separate role or institution-admin permission is defined.

### 1.3 Response envelope

Every response with a body uses this envelope:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": null
}
```

Error response:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "fields": { "title": "Required." }
  },
  "meta": null
}
```

`meta` is used for paginated results and otherwise is `null`. A `204 No Content` response has no body.

### 1.4 HTTP status codes

| Status | Use |
|---|---|
| `200 OK` | Read or update succeeded; or a synchronous action completed |
| `201 Created` | Resource created |
| `202 Accepted` | Long-running experiment run accepted for background processing |
| `204 No Content` | Delete or logout succeeded without a response body |
| `400 Bad Request` | Malformed JSON, query, path identifier, or field validation error |
| `401 Unauthorized` | Credential missing, invalid, or revoked; or invalid login credentials |
| `404 Not Found` | Resource does not exist or is outside the teacher's ownership |
| `409 Conflict` | Duplicate request, invalid lifecycle transition, or conflicting state |
| `422 Unprocessable Content` | Syntactically valid request cannot be processed for the current resource/configuration |
| `429 Too Many Requests` | Request or provider usage limit reached |
| `500 Internal Server Error` | Unexpected server failure |
| `502 Bad Gateway` | Upstream AI provider returned an invalid/unusable response |
| `503 Service Unavailable` | Required database or provider dependency is unavailable |
| `504 Gateway Timeout` | Upstream provider request timed out |

### 1.5 Error codes

| Code | Typical status | Meaning |
|---|---:|---|
| `AUTH_REQUIRED` | 401 | Missing authentication credential |
| `INVALID_CREDENTIALS` | 401 | Email/password combination is invalid |
| `CREDENTIAL_INVALID` | 401 | Credential is invalid or revoked |
| `VALIDATION_ERROR` | 400 | Request fields or query parameters are invalid |
| `NOT_FOUND` | 404 | Resource does not exist or is not owned by the caller |
| `DUPLICATE_EMAIL` | 409 | Email is already registered |
| `INVALID_STATE` | 409 | Operation is not allowed in the current state |
| `DUPLICATE_RUN_REQUEST` | 409 | An equivalent run request is already active |
| `RUN_NOT_COMPLETE` | 409 | Results/report are not ready because required stages have not completed |
| `RUN_CONFIGURATION_INCOMPLETE` | 422 | Experiment is missing required run configuration |
| `AI_PROVIDER_ERROR` | 502 | Provider failed or returned an invalid response |
| `AI_PROVIDER_UNAVAILABLE` | 503 | Provider is unavailable |
| `AI_PROVIDER_TIMEOUT` | 504 | Provider call timed out |
| `RATE_LIMITED` | 429 | Request or provider usage limit exceeded |
| `INTERNAL` | 500 | Unexpected server failure |

Messages are safe for clients and must not expose secrets, prompts containing protected data, stack traces, or provider credentials.

### 1.6 Pagination, filtering, sorting, and search

List endpoints accept `page` (one-based integer, default `1`) and `limit` (positive integer, default `20`). Responses include `meta: { "page": n, "limit": n, "total": n }`. The implementation must enforce a finite maximum page size; the exact cap is an implementation setting.

- Experiments support filtering by `subject`, `educationLevel`, and `status`, text search over `title` and `concept`, and sorting by `createdAt` or `updatedAt`.
- Learners support pagination and text search over profile display fields. No profile filter set is specified.
- Explanations are listed within one experiment and may be ordered by their saved order/creation order. The contract imposes no maximum explanation count.
- Unless stated otherwise, list results are scoped to the authenticated teacher.

### 1.7 Validation and partial updates

- Unknown fields are rejected or ignored consistently by the implementation; the implementation must document the chosen behavior. Fields marked optional may be omitted on update. Omitted values are unchanged; `null` is not interchangeable with omission unless a field explicitly permits clearing.
- Required request values must be non-empty and type-correct. IDs must be valid ObjectId strings. Input validation happens before persistence or AI processing.
- Length and upload limits must be configured and documented by implementation; the specification does not set numeric limits except that explanations have no fixed maximum count.
- Passwords and password hashes are never returned in DTOs.

## 2. Shared data shapes

These DTOs describe API-facing data. The server may include additional read-only timestamps where indicated but must not expose internal secrets or raw provider credentials.

### 2.1 Teacher DTO

```json
{
  "id": "ObjectId",
  "fullName": "Teacher name",
  "email": "teacher@example.test",
  "subject": "Subject (optional)",
  "specialization": "Specialization (optional)",
  "educationLevel": "Education level (optional)",
  "createdAt": "2026-12-13T12:00:00.000Z",
  "updatedAt": "2026-12-13T12:00:00.000Z"
}
```

`subject`, `specialization`, and `educationLevel` are optional teacher profile properties and may be omitted when unset.

### 2.2 Virtual learner DTO

```json
{
  "id": "ObjectId",
  "name": "Profile display name",
  "avatar": "avatar reference or URL",
  "description": "Brief personality description",
  "cognitiveProfile": "Profile description",
  "initialKnowledge": "Defined initial knowledge level",
  "strengths": [],
  "weaknesses": [],
  "commonMisconceptions": [],
  "learningBehavior": "Learning behavior",
  "responsePatterns": "Response pattern in new situations"
}
```

The profile DTO exposes the characteristics specified in `cahier_charge.md`. It does not expose mutable per-run learning state.

### 2.3 Experiment DTO

```json
{
  "id": "ObjectId",
  "title": "Experiment title",
  "subject": "Subject",
  "educationLevel": "Education level",
  "concept": "Concept or topic",
  "description": "Brief concept description",
  "learningObjectives": ["Objective"],
  "prerequisites": ["Optional prerequisite"],
  "selectedLearners": ["ObjectId"],
  "status": "Draft",
  "explanationCount": 0,
  "createdAt": "2026-12-13T12:00:00.000Z",
  "updatedAt": "2026-12-13T12:00:00.000Z",
  "lastRunAt": null,
  "latestRunId": null,
  "latestCompletedRunId": null
}
```

### 2.4 Explanation DTO

```json
{
  "id": "ObjectId",
  "experimentId": "ObjectId",
  "title": "Explanation title",
  "content": "Explanation content",
  "examples": [],
  "analogies": [],
  "teachingMethod": "Optional method description",
  "sequence": 0,
  "version": 1,
  "createdAt": "2026-12-13T12:00:00.000Z",
  "updatedAt": "2026-12-13T12:00:00.000Z"
}
```

An explanation used by a run is copied into that run's immutable snapshot. Subsequent edits do not alter the snapshot.

### 2.5 Run and result DTOs

```json
{
  "id": "ObjectId",
  "experimentId": "ObjectId",
  "runNumber": 1,
  "status": "Simulating",
  "currentStage": "Simulating",
  "explanationCount": 2,
  "learnerCount": 3,
  "startedAt": "2026-12-13T12:00:00.000Z",
  "completedAt": null,
  "error": null
}
```

Allowed run statuses are `Draft`, `Ready`, `Initializing`, `Simulating`, `Assessing`, `Analyzing`, `Completed`, and `Failed`. `currentStage` reports the actual current stage; the API does not invent percentage progress. Error details returned to the client are safe summaries, not internal stack traces.

Completed result/report DTOs include the overall summary, explanation comparisons, learner comparisons, strengths, weaknesses, insights, recommendations, questions, answers, scores, and feedback described in Sections 5.8 and 5.10 of `cahier_charge.md`. The response must identify that results are AI-supported simulations and not conclusive evidence about real learners.

## 3. Authentication and profile

### 3.1 `POST /auth/register`

**Auth:** Public. Create a teacher account.

Request:

```json
{
  "fullName": "Teacher name",
  "email": "teacher@example.test",
  "password": "plaintext supplied over HTTPS"
}
```

`fullName`, `email`, and `password` are required. `subject`, `specialization`, and `educationLevel` may be supplied optionally for compatibility, but the registration form does not request them. Password is hashed before storage and is never returned. Optional profile fields may be completed later through profile settings.

**Success:** `201 Created`, `data: { "user": <Teacher DTO> }`. The teacher can then authenticate through the login endpoint; registration does not assume an automatic login.

**Errors:** `400 VALIDATION_ERROR`; `409 DUPLICATE_EMAIL`.

### 3.2 `POST /auth/login`

**Auth:** Public. Authenticate with email and password.

Request: `{ "email": "teacher@example.test", "password": "..." }`.

**Success:** `200 OK`, `data: { "user": <Teacher DTO>, "credential": "..." }`.

**Errors:** `400 VALIDATION_ERROR`; `401 INVALID_CREDENTIALS`.

### 3.3 `POST /auth/logout`

**Auth:** Required. Revoke the current credential/session.

**Success:** `204 No Content`.

### 3.4 `GET /auth/me`

**Auth:** Required. Return the authenticated teacher.

**Success:** `200 OK`, `data: <Teacher DTO>`.

### 3.5 `POST /auth/password/forgot`

**Auth:** Public. Begin password recovery for an email address.

Request: `{ "email": "teacher@example.test" }`.

**Success:** `202 Accepted`, generic response that does not reveal whether the email is registered. Recovery delivery details are not specified by the source requirements.

**Errors:** `400 VALIDATION_ERROR`; `429 RATE_LIMITED`.

### 3.6 `POST /auth/password/reset`

**Auth:** Public, using a single-use recovery token.

Request: `{ "token": "recovery token", "newPassword": "..." }`.

**Success:** `200 OK`, `data: { "message": "Password updated." }`.

**Errors:** `400 VALIDATION_ERROR`; `401 CREDENTIAL_INVALID`; `429 RATE_LIMITED`.

### 3.7 `GET /users/profile`

**Auth:** Required. Return the caller's teacher profile.

**Success:** `200 OK`, `data: <Teacher DTO>`.

### 3.8 `PUT /users/profile`

**Auth:** Required. Update the caller's profile. Request may contain any subset of `fullName`, `subject`, `specialization`, and `educationLevel`. Password changes use a dedicated authenticated password-change operation if provided by implementation; no such endpoint is specified in the source contract.

**Success:** `200 OK`, `data: <updated Teacher DTO>`.

**Errors:** `400 VALIDATION_ERROR`.

## 4. Experiments

### 4.1 `POST /experiments`

**Auth:** Required. Create an experiment, normally in `Draft` status.

Request:

```json
{
  "title": "Experiment title",
  "subject": "Subject",
  "educationLevel": "Education level",
  "concept": "Concept or topic",
  "description": "Brief description and learning context",
  "learningObjectives": ["Objective"],
  "prerequisites": ["Optional prerequisite"],
  "selectedLearners": ["ObjectId"]
}
```

`prerequisites` and `selectedLearners` may be empty. The experiment belongs to the authenticated teacher.

**Success:** `201 Created`, `data: <Experiment DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND` if any supplied learner ID is unavailable.

### 4.2 `GET /experiments`

**Auth:** Required. List only the caller's experiments.

Query: `page`, `limit`, optional `subject`, `educationLevel`, `status`, `search`, `sortBy=createdAt|updatedAt`, `sortOrder=asc|desc`.

**Success:** `200 OK`, `data: <Experiment DTO[]>`, paginated `meta`.

### 4.3 `GET /experiments/{experimentId}`

**Auth:** Required. Read an owned experiment.

**Success:** `200 OK`, `data: <Experiment DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`.

### 4.4 `PUT /experiments/{experimentId}`

**Auth:** Required. Update an owned experiment's editable fields from the create request. Omitted fields remain unchanged. Selected learner IDs are validated and stored as the experiment's current selection; each run snapshots the selection it uses.

**Success:** `200 OK`, `data: <Experiment DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`; `409 INVALID_STATE` where the requested change conflicts with lifecycle rules.

### 4.5 `DELETE /experiments/{experimentId}`

**Auth:** Required. Request deletion of an owned experiment and its associated data under the applicable deletion policy.

**Success:** `204 No Content`.

**Errors:** `404 NOT_FOUND`; `409 INVALID_STATE` if deletion is disallowed by the applicable policy.

The deletion/retention policy is not defined in the requirements and must be settled before implementation.

### 4.6 `POST /experiments/{experimentId}/copy`

**Auth:** Required. Create a new teacher-owned draft copy of an experiment, including its editable explanation content and configuration. Historical run results are not treated as runs of the copy.

**Success:** `201 Created`, `data: <Experiment DTO>`.

**Errors:** `404 NOT_FOUND`.

The operation supports the specified ?create a new copy? history action; copied-record field behavior must retain ownership isolation.

## 5. Explanations

### 5.1 `POST /experiments/{experimentId}/explanations`

**Auth:** Required. Add an explanation to an owned experiment. There is no fixed maximum number.

Request:

```json
{
  "title": "Explanation title",
  "content": "Explanation content",
  "examples": [],
  "analogies": [],
  "teachingMethod": "Optional method description",
  "sequence": 0
}
```

**Success:** `201 Created`, `data: <Explanation DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`; `409 INVALID_STATE` if the experiment state does not permit the change.

### 5.2 `GET /experiments/{experimentId}/explanations`

**Auth:** Required. List explanations for an owned experiment.

Query: optional `page`, `limit`, `sortBy=sequence|createdAt`, `sortOrder=asc|desc`.

**Success:** `200 OK`, `data: <Explanation DTO[]>`, paginated `meta` when pagination is supplied or required by implementation.

### 5.3 `PUT /explanations/{explanationId}`

**Auth:** Required. Update an explanation only when its parent experiment is owned by the caller. Editable fields are those in the create request. Increment the explanation version when content changes. Existing run snapshots remain unchanged.

**Success:** `200 OK`, `data: <Explanation DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`; `409 INVALID_STATE`.

### 5.4 `DELETE /explanations/{explanationId}`

**Auth:** Required. Delete an explanation from an owned experiment that has not started, as specified for pre-run editing.

**Success:** `204 No Content`.

**Errors:** `404 NOT_FOUND`; `409 INVALID_STATE` if the experiment has started or the explanation is otherwise protected by an existing run.

### 5.5 `POST /explanations/{explanationId}/duplicate`

**Auth:** Required. Duplicate an editable explanation in its owned experiment as a new explanation that can be modified independently. The copy is not a run snapshot.

**Success:** `201 Created`, `data: <Explanation DTO>`.

**Errors:** `404 NOT_FOUND`; `409 INVALID_STATE` if duplication is unavailable in the current experiment state.

The duplicate action is required by the explanation editor. The duplicate route is an API representation of that operation.

### 5.6 `POST /explanations/{explanationId}/revisions` (V2, additive)

**Auth:** Required; the explanation must belong to an owned experiment. Creates a **new** explanation linked to its source (used by X-Ray "Save as new version"). The source explanation and every run snapshot are never modified.

Request (strict): `{ "content": "required", "title?": "...", "examples?": [], "analogies?": [], "teachingMethod?": "...", "sourceRunId?": "ObjectId", "changeSummary?": "≤ 2000 chars" }`. Omitted optional fields are carried over from the source; the title defaults to the source title with a ` — v{revision}` suffix.

**Success:** `201 Created`, `data: <Explanation DTO>` with `revision = source.revision + 1` and `derivedFrom: { explanationId, version, runId }`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND` (foreign explanation, or `sourceRunId` not from the same experiment / not containing the source snapshot); `409 INVALID_STATE` while a run of the experiment is active.

### 5.7 `GET /explanations/{explanationId}/history` (V2, additive)

**Auth:** Required. Returns `{ explanationId, rootExplanationId, lineage: [<Explanation DTO>], testedVersions: [{ runId, runNumber, runStatus, startedAt, completedAt, explanationId, title, version, content }] }` from persisted explanations and immutable run snapshots. Zero AI calls. **Errors:** `404 NOT_FOUND`.

## 6. Virtual learners

### 6.1 `GET /learners`

**Auth:** Required. Browse active virtual learner profiles.

Query: optional `page`, `limit`, `search`.

**Success:** `200 OK`, `data: <Virtual learner DTO[]>`, paginated `meta`.

### 6.2 `GET /learners/{learnerId}`

**Auth:** Required. Read one available profile.

**Success:** `200 OK`, `data: <Virtual learner DTO>`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`.

### 6.3 `POST /learners/suggested-group`

**Auth:** Required. Return a system-suggested group from available profiles for the supplied experiment context. This does not change the experiment until the teacher saves the selection.

Request:

```json
{
  "subject": "Subject",
  "educationLevel": "Education level",
  "concept": "Concept or topic",
  "learningObjectives": ["Objective"]
}
```

**Success:** `200 OK`, `data: { "learners": <Virtual learner DTO[]> }`.

The specification requires a suggested group but does not prescribe its selection algorithm or group size; these remain implementation decisions and must not alter profile characteristics.

## 7. Experiment execution and results

### 7.1 `POST /experiments/{experimentId}/runs`

**Auth:** Required. Start a run using the experiment's current saved explanations and learner selection. The backend captures immutable explanation/learner snapshots and creates an independent baseline state for each learner?explanation pair.

Request body: empty. Configuration changes must first be saved to the experiment.

**Success:** `202 Accepted`, `data: <Run DTO>` with initial `Ready`/processing status. Processing continues in the background; the HTTP request does not remain open for the complete run.

**Errors:** `404 NOT_FOUND`; `409 DUPLICATE_RUN_REQUEST` if an equivalent run is already active; `422 RUN_CONFIGURATION_INCOMPLETE` if no usable explanation/learner configuration exists.

On acceptance, the system advances through the specified run stages: `Initializing`, `Simulating`, `Assessing`, `Analyzing`, then `Completed`, or `Failed` if execution cannot finish. Successful stage outputs are retained for retry/resume. No percentage is returned unless actual measurable progress is available.

### 7.2 `GET /runs/{runId}/status`

**Auth:** Required; run must belong to an experiment owned by the caller.

**Success:** `200 OK`, `data: <Run DTO>`. `currentStage` and `status` reflect persisted processing state. `error` is `null` or a safe summary.

V2 (additive): `data.executionProgress = { pairsTotal, simulations: { completed, failed, total }, assessments: { completed, failed, total }, reportReady }`, counted from persisted `Simulations`, `Assessments` and `Reports`. Clients must not derive or display a percentage beyond these counts. The `POST /experiments/{experimentId}/runs` response is unchanged.

**Errors:** `404 NOT_FOUND`.

### 7.2a `GET /experiments/{experimentId}/runs` (V2, additive)

**Auth:** Required; owned experiment only. **Success:** `200 OK`, `data: [<Run DTO> + { explanations: [{ explanationId, title, version, sequence }], learners: [{ learnerId, name }] }]`, newest first. Used to reopen past runs and choose Impact comparisons. Zero AI calls. **Errors:** `404 NOT_FOUND`.

### 7.3 `POST /runs/{runId}/retry`

**Auth:** Required; run must belong to an experiment owned by the caller.

Retry a failed run, resuming from successful persisted work where possible. Do not repeat successful expensive operations without cause.

**Success:** `202 Accepted`, `data: <Run DTO>`.

**Errors:** `404 NOT_FOUND`; `409 INVALID_STATE` if the run is not retryable or is already active.

### 7.4 `GET /runs/{runId}/results`

**Auth:** Required; run must belong to an experiment owned by the caller.

Return saved detailed results after all required simulations, assessments, and analyses have completed. This includes explanation-level and learner-level outcomes, retained questions/answers/scores, and grounded interpretation.

**Success:** `200 OK`, `data: <Completed results DTO>`.

**Errors:** `404 NOT_FOUND`; `409 RUN_NOT_COMPLETE`.

### 7.5 `GET /reports/{runId}`

**Auth:** Required; report/run must belong to an experiment owned by the caller.

Return the saved report view for a completed run: overall summary, comparison, explanation analysis, learner analysis, interpretation, recommendations, and the AI-simulation caveat. This endpoint reads stored results and must not invoke AI merely to render the report.

**Success:** `200 OK`, `data: <Report DTO>`.

**Errors:** `404 NOT_FOUND`; `409 RUN_NOT_COMPLETE`.

## 8. AI assistance

These routes request proposals only. They do not save or apply a changed explanation. The teacher reviews and applies any accepted content through the explanation update operation.

### 8.1 `POST /ai/suggest-explanation`

**Auth:** Required. Generate an alternative explanation proposal using the supplied owned experiment context.

Request:

```json
{
  "experimentId": "ObjectId",
  "learningObjectives": ["Objective"],
  "instruction": "Optional teacher guidance"
}
```

**Success:** `200 OK`, `data: { "proposal": { "title": "...", "content": "...", "examples": [], "analogies": [] } }`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`; `429 RATE_LIMITED`; `502 AI_PROVIDER_ERROR`; `503 AI_PROVIDER_UNAVAILABLE`; `504 AI_PROVIDER_TIMEOUT`.

### 8.2 `POST /ai/improve-explanation`

**Auth:** Required. Generate an improved explanation proposal for an existing explanation in an owned experiment.

Request:

```json
{
  "explanationId": "ObjectId",
  "instruction": "Optional teacher guidance"
}
```

**Success:** `200 OK`, `data: { "proposal": { "title": "...", "content": "...", "examples": [], "analogies": [] } }`.

**Errors:** `400 VALIDATION_ERROR`; `404 NOT_FOUND`; `429 RATE_LIMITED`; `502 AI_PROVIDER_ERROR`; `503 AI_PROVIDER_UNAVAILABLE`; `504 AI_PROVIDER_TIMEOUT`.

Provider credentials, raw prompts, and unvalidated provider payloads are never returned.

### 8.3 `POST /ai/xray-suggestion` (V2, additive)

**Auth:** Required; AI rate limit applies. Proposal-only: proposes a targeted rewrite of one passage of a tested explanation, grounded in the completed run's persisted evidence. Never mutates the database.

Request (strict): `{ "runId": "ObjectId", "explanationId": "ObjectId", "passage": "4..2000 chars, verbatim from the tested explanation snapshot", "instruction?": "..." }`.

**Success:** `200 OK`, `data: { suggestion: { originalPassage, revisedPassage, rationale, addressedMisconceptions[] }, evidence: { inferredLinks[], observedAnswers[] }, generatedBy: "ai" | "mock" }`. `inferredLinks` are simulated misconceptions whose cited trigger matches the passage; `observedAnswers` are graded answers from those learners that were incorrect or flagged as reflecting a misconception.

**Errors:** `400 VALIDATION_ERROR` (passage not verbatim, or no simulated evidence linked to it); `404 NOT_FOUND`; `409 RUN_NOT_COMPLETE`; `429 RATE_LIMITED`; `502 AI_PROVIDER_ERROR` (including output that fails schema validation); `503 AI_PROVIDER_UNAVAILABLE`; `504 AI_PROVIDER_TIMEOUT`.

### 8.4 `POST /ai/translate` (V2, additive)

**Auth:** Required; the run's experiment must belong to the caller; AI rate limit applies. Proposal-only: translates run content into the reader's language. Nothing is stored and the original evidence is never modified; the UI shows the result labelled as a translation below the original. X-Ray quotations of the teacher's explanation are never sent.

Request (strict): `{ "runId": "ObjectId", "targetLanguage": "ar" | "en", "items": [{ "id": "1..120 chars, unique", "text": "1..4000 chars" }] }` (1–30 items, at most 12 000 characters in total).

**Success:** `200 OK`, `data: { sourceLanguage, targetLanguage, translations: [{ id, text }], generatedBy: "ai" | "mock" }`. The mock provider cannot translate: it returns a labelled placeholder in the target language that quotes the original.

**Errors:** `400 VALIDATION_ERROR`; `401`; `404 NOT_FOUND`; `429 RATE_LIMITED`; `502 AI_PROVIDER_ERROR` (incomplete output, or output not in the target language); `503`; `504`.

### 8.5 Language of generated content (V2)

- Experiments accept an optional `language` (`ar` | `en`) on create and update. When it is omitted, it is inferred from the experiment text on create, and again on an update that changes the text (title, subject, concept, description or objectives); an explicit value always wins. The response always includes `language` (inferred for older experiments). `GET /reports/{runId}` includes `language`; `GET /runs/{runId}/results` includes `experimentSnapshot.language`.
- Every AI stage and teacher tool (§8.1–8.3) generates in the language frozen in the run snapshot, or the experiment's language for tools outside a run. The output is checked against the language: identifiers, enums, quoted spans and verbatim echoes of the request input are exempt. A mismatch is retried up to `AI_LANGUAGE_RETRIES` times (0–3, default 1) with a correction note, then fails with `502 AI_PROVIDER_ERROR` ("The AI response was not written in the experiment language. Please retry."). The run can then be retried (§7.3).
- `Accept-Language: ar…` localizes catalogue data only (virtual learner profiles); any other value means English. It never changes an experiment's generated content.

## 9. Endpoint index

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | Register teacher |
| POST | `/auth/login` | Authenticate teacher |
| POST | `/auth/logout` | Revoke current credential |
| GET | `/auth/me` | Read authenticated identity |
| POST | `/auth/password/forgot` | Begin password recovery |
| POST | `/auth/password/reset` | Reset password with recovery token |
| GET | `/users/profile` | Read profile |
| PUT | `/users/profile` | Update profile |
| POST | `/experiments` | Create experiment |
| GET | `/experiments` | List owned experiments |
| GET | `/experiments/{experimentId}` | Read experiment |
| PUT | `/experiments/{experimentId}` | Update experiment/configuration |
| DELETE | `/experiments/{experimentId}` | Delete experiment under policy |
| POST | `/experiments/{experimentId}/copy` | Copy experiment to a draft |
| POST | `/experiments/{experimentId}/explanations` | Add explanation |
| GET | `/experiments/{experimentId}/explanations` | List experiment explanations |
| PUT | `/explanations/{explanationId}` | Update explanation |
| DELETE | `/explanations/{explanationId}` | Delete pre-run explanation |
| POST | `/explanations/{explanationId}/duplicate` | Duplicate explanation |
| POST | `/explanations/{explanationId}/revisions` | Create linked new version (V2) |
| GET | `/explanations/{explanationId}/history` | Version lineage and tested versions (V2) |
| GET | `/learners` | Browse learner profiles |
| GET | `/learners/{learnerId}` | Read learner profile |
| POST | `/learners/suggested-group` | Suggest a learner group |
| POST | `/experiments/{experimentId}/runs` | Start run |
| GET | `/experiments/{experimentId}/runs` | List owned runs of an experiment (V2) |
| GET | `/runs/{runId}/status` | Read run state (+ V2 `executionProgress`) |
| POST | `/runs/{runId}/retry` | Retry/resume failed run |
| GET | `/runs/{runId}/results` | Read completed detailed results |
| GET | `/reports/{runId}` | Read completed report |
| POST | `/ai/suggest-explanation` | Request alternative proposal |
| POST | `/ai/improve-explanation` | Request improvement proposal |
| POST | `/ai/xray-suggestion` | Evidence-linked passage rewrite proposal (V2) |
| POST | `/ai/translate` | Labelled, unstored translation of run content (V2) |

## 10. Operations intentionally not specified

- **Attachments/file uploads:** The specification permits supported educational materials ?when supported? but does not define formats, storage, or limits. No upload endpoint is defined until those details are settled.
- **Live status transport:** Clients may poll `GET /runs/{runId}/status`. SSE may be added if selected in the infrastructure phase; no WebSocket/SSE route is assumed here.
- **Resource content:** No service, condition, document, link, fixed question set, decision, or expert message endpoint is defined without the missing `ressources/` source.
- **Assessment authoring/grading by teachers:** No such routes exist; assessments are generated, answered, and graded automatically.

## 11. Open questions and contract decisions

### Open questions

1. `ressources/` and `Ressources.md` are absent. If actual resource content must be exposed by the API, its types and access patterns remain unknown.
2. Authentication credential format, expiration, refresh/revocation storage, and password recovery delivery channel are unspecified. The contract fixes a Bearer header boundary but leaves its implementation open.
3. The specification's suggested endpoint list does not include password recovery despite requiring password recovery; this contract adds forgot/reset routes, but delivery and token rules need confirmation in implementation planning.
4. Experiment deletion policy and whether/how deletion cascades to historical runs/reports are unspecified.
5. Supported attachment formats, size limits, and storage behavior are unspecified, so uploads are deferred.
6. Suggested learner group algorithm, group size, and configurable assessment detail are unspecified.
7. Maximum pagination limit, validation length limits, and request-rate policies need implementation values.
8. `POST /users/profile`/dedicated password change is not specified. Profile update covers the defined non-password profile fields; password change behavior needs a contract decision if required beyond password recovery.

### Assumptions recorded

- Offset pagination defaults to `page=1` and `limit=20`; maximum is configurable rather than assigned a source-unsupported number.
- Teacher ownership failures return `404` to avoid disclosing another user's resources.
- A run starts from the configuration already saved to the experiment; configuration is snapshotted for each run.
- `POST /learners/suggested-group`, experiment copy, and explanation duplication express explicit UI capabilities as API operations; their selection/copy policies must not introduce new business rules.
- Success/error envelopes and stable error codes provide one consistent contract across routes; these are interface conventions, not new product requirements.

import {
  boolean,
  index,
  json,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const projectStatusValues = [
  "planned",
  "in_progress",
  "validated",
  "released",
] as const;
export const assistantMessageStatusValues = [
  "queued",
  "generating",
  "completed",
  "error",
] as const;
export const taskStatusValues = ["todo", "in_progress", "completed"] as const;
export const taskPriorityValues = ["low", "medium", "high"] as const;

export const projectRecords = mysqlTable(
  "project_records",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: varchar("title", { length: 160 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    difficulty: int("difficulty").notNull(),
    platforms: text("platforms").notNull(),
    releaseOrder: int("releaseOrder").notNull(),
    status: mysqlEnum("status", projectStatusValues)
      .default("planned")
      .notNull(),
    summary: text("summary").notNull(),
    prerequisites: text("prerequisites").notNull(),
    validationCriteria: text("validationCriteria").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("project_records_release_order_idx").on(table.releaseOrder),
    index("project_records_status_idx").on(table.status),
  ]
);

export const assistantSessions = mysqlTable(
  "assistant_sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    summary: text("summary"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    lastActivityAt: timestamp("lastActivityAt").defaultNow().notNull(),
  },
  table => [
    index("assistant_sessions_user_activity_idx").on(
      table.userId,
      table.lastActivityAt
    ),
  ]
);

export const assistantMessages = mysqlTable(
  "assistant_messages",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    sessionId: varchar("sessionId", { length: 64 })
      .notNull()
      .references(() => assistantSessions.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", ["user", "assistant", "system"]).notNull(),
    content: text("content").notNull(),
    model: varchar("model", { length: 160 }),
    status: mysqlEnum("status", assistantMessageStatusValues)
      .default("completed")
      .notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("assistant_messages_session_created_idx").on(
      table.sessionId,
      table.createdAt
    ),
  ]
);

export const userTasks = mysqlTable(
  "user_tasks",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: varchar("sessionId", { length: 64 }).references(
      () => assistantSessions.id,
      { onDelete: "set null" }
    ),
    title: varchar("title", { length: 240 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", taskStatusValues).default("todo").notNull(),
    priority: mysqlEnum("priority", taskPriorityValues)
      .default("medium")
      .notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("user_tasks_user_status_idx").on(table.userId, table.status),
    index("user_tasks_session_idx").on(table.sessionId),
  ]
);

export type ProjectRecord = typeof projectRecords.$inferSelect;
export type AssistantSession = typeof assistantSessions.$inferSelect;
export type AssistantMessage = typeof assistantMessages.$inferSelect;
export type UserTask = typeof userTasks.$inferSelect;

/**
 * Agent runtime tables (spec section 5.1, plus agent_events for SSE
 * replay and run state columns for restart resume; see ADR 0002).
 * Column names follow this file's camelCase convention.
 */

export const agentRunStatusValues = [
  "queued",
  "running",
  "awaiting_approval",
  "succeeded",
  "failed",
  "cancelled",
  "budget_exceeded",
  "step_limit",
  "timed_out",
] as const;
export const agentApprovalKindValues = [
  "tool",
  "clarification",
  "publish",
] as const;
export const agentApprovalStatusValues = [
  "pending",
  "approved",
  "rejected",
  "expired",
] as const;
export const agentOutputReviewValues = [
  "draft",
  "in_review",
  "approved",
  "rejected",
  "published",
] as const;
export const agentPermissionValues = [
  "read",
  "write",
  "external",
  "publish",
  "destructive",
] as const;

export const agentRuns = mysqlTable(
  "agent_runs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    ownerId: varchar("ownerId", { length: 128 }).notNull(),
    ownerKind: mysqlEnum("ownerKind", ["guest", "user"]).notNull(),
    agentKey: varchar("agentKey", { length: 64 }).notNull(),
    goal: text("goal").notNull(),
    inputJson: json("inputJson").notNull(),
    status: mysqlEnum("status", agentRunStatusValues)
      .default("queued")
      .notNull(),
    budgetJson: json("budgetJson").notNull(),
    spentJson: json("spentJson").notNull(),
    mode: mysqlEnum("mode", ["live", "mock"]).default("mock").notNull(),
    promptHash: varchar("promptHash", { length: 64 }).notNull(),
    stateJson: json("stateJson"),
    cancelRequested: boolean("cancelRequested").default(false).notNull(),
    errorCode: varchar("errorCode", { length: 64 }),
    errorMessage: text("errorMessage"),
    startedAt: timestamp("startedAt").defaultNow().notNull(),
    finishedAt: timestamp("finishedAt"),
  },
  table => [
    index("agent_runs_owner_started_idx").on(table.ownerId, table.startedAt),
    index("agent_runs_status_idx").on(table.status),
  ]
);

export const agentSteps = mysqlTable(
  "agent_steps",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    idx: int("idx").notNull(),
    modelName: varchar("modelName", { length: 160 }).notNull(),
    promptTokens: int("promptTokens").notNull(),
    completionTokens: int("completionTokens").notNull(),
    latencyMs: int("latencyMs").notNull(),
    assistantText: text("assistantText").notNull(),
    finishReason: varchar("finishReason", { length: 64 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("agent_steps_run_idx_idx").on(table.runId, table.idx)]
);

export const agentToolCalls = mysqlTable(
  "agent_tool_calls",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    stepId: varchar("stepId", { length: 64 }),
    toolName: varchar("toolName", { length: 100 }).notNull(),
    argsJson: json("argsJson"),
    resultJson: json("resultJson"),
    resultTruncated: boolean("resultTruncated").default(false).notNull(),
    permission: mysqlEnum("permission", agentPermissionValues).notNull(),
    approvalId: varchar("approvalId", { length: 64 }),
    status: varchar("status", { length: 32 }).notNull(),
    durationMs: int("durationMs").notNull(),
    errorCode: varchar("errorCode", { length: 64 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("agent_tool_calls_run_idx").on(table.runId)]
);

export const agentApprovals = mysqlTable(
  "agent_approvals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    toolCallId: varchar("toolCallId", { length: 64 }),
    kind: mysqlEnum("kind", agentApprovalKindValues).notNull(),
    payloadJson: json("payloadJson"),
    status: mysqlEnum("status", agentApprovalStatusValues)
      .default("pending")
      .notNull(),
    decidedBy: varchar("decidedBy", { length: 128 }),
    decidedAt: timestamp("decidedAt"),
    note: text("note"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt"),
  },
  table => [index("agent_approvals_run_idx").on(table.runId)]
);

export const agentMemories = mysqlTable(
  "agent_memories",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    ownerId: varchar("ownerId", { length: 128 }).notNull(),
    scope: mysqlEnum("scope", ["run", "project", "user"]).notNull(),
    key: varchar("key", { length: 200 }).notNull(),
    content: text("content").notNull(),
    sourceRunId: varchar("sourceRunId", { length: 64 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt"),
  },
  table => [
    index("agent_memories_owner_scope_idx").on(table.ownerId, table.scope),
  ]
);

export const agentSources = mysqlTable(
  "agent_sources",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    sourceType: varchar("sourceType", { length: 64 }).notNull(),
    externalId: varchar("externalId", { length: 300 }),
    url: varchar("url", { length: 2000 }),
    title: text("title").notNull(),
    authorsJson: json("authorsJson").notNull(),
    year: int("year"),
    venue: varchar("venue", { length: 500 }),
    doi: varchar("doi", { length: 300 }),
    abstract: text("abstract"),
    rawJson: json("rawJson").notNull(),
    retrievedAt: timestamp("retrievedAt").defaultNow().notNull(),
  },
  table => [index("agent_sources_run_idx").on(table.runId)]
);

export const agentOutputs = mysqlTable(
  "agent_outputs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    kind: varchar("kind", { length: 100 }).notNull(),
    contentJson: json("contentJson").notNull(),
    reviewStatus: mysqlEnum("reviewStatus", agentOutputReviewValues)
      .default("draft")
      .notNull(),
    reviewedBy: varchar("reviewedBy", { length: 128 }),
    reviewedAt: timestamp("reviewedAt"),
    disclosureText: text("disclosureText").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("agent_outputs_run_idx").on(table.runId)]
);

export const agentEvents = mysqlTable(
  "agent_events",
  {
    id: int("id").autoincrement().primaryKey(),
    runId: varchar("runId", { length: 64 }).notNull(),
    seq: int("seq").notNull(),
    eventJson: json("eventJson").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("agent_events_run_seq_idx").on(table.runId, table.seq)]
);

export const evalRuns = mysqlTable("eval_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  agentKey: varchar("agentKey", { length: 64 }).notNull(),
  gitSha: varchar("gitSha", { length: 64 }).notNull(),
  adapterMode: mysqlEnum("adapterMode", ["live", "mock"]).notNull(),
  startedAt: timestamp("startedAt").defaultNow().notNull(),
  summaryJson: json("summaryJson"),
});

export const evalCaseResults = mysqlTable(
  "eval_case_results",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    evalRunId: varchar("evalRunId", { length: 64 }).notNull(),
    caseKey: varchar("caseKey", { length: 100 }).notNull(),
    scoresJson: json("scoresJson"),
    passed: boolean("passed").default(false).notNull(),
    notes: text("notes").notNull(),
    grader: varchar("grader", { length: 100 }).notNull(),
  },
  table => [index("eval_case_results_run_idx").on(table.evalRunId)]
);

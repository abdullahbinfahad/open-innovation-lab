CREATE TABLE `agent_approvals` (
	`id` varchar(64) NOT NULL,
	`runId` varchar(64) NOT NULL,
	`toolCallId` varchar(64),
	`kind` enum('tool','clarification','publish') NOT NULL,
	`payloadJson` json,
	`status` enum('pending','approved','rejected','expired') NOT NULL DEFAULT 'pending',
	`decidedBy` varchar(128),
	`decidedAt` timestamp,
	`note` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	CONSTRAINT `agent_approvals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`runId` varchar(64) NOT NULL,
	`seq` int NOT NULL,
	`eventJson` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_memories` (
	`id` varchar(64) NOT NULL,
	`ownerId` varchar(128) NOT NULL,
	`scope` enum('run','project','user') NOT NULL,
	`key` varchar(200) NOT NULL,
	`content` text NOT NULL,
	`sourceRunId` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	CONSTRAINT `agent_memories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_outputs` (
	`id` varchar(64) NOT NULL,
	`runId` varchar(64) NOT NULL,
	`kind` varchar(100) NOT NULL,
	`contentJson` json NOT NULL,
	`reviewStatus` enum('draft','in_review','approved','rejected','published') NOT NULL DEFAULT 'draft',
	`reviewedBy` varchar(128),
	`reviewedAt` timestamp,
	`disclosureText` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_outputs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_runs` (
	`id` varchar(64) NOT NULL,
	`ownerId` varchar(128) NOT NULL,
	`ownerKind` enum('guest','user') NOT NULL,
	`agentKey` varchar(64) NOT NULL,
	`goal` text NOT NULL,
	`inputJson` json NOT NULL,
	`status` enum('queued','running','awaiting_approval','succeeded','failed','cancelled','budget_exceeded','step_limit','timed_out') NOT NULL DEFAULT 'queued',
	`budgetJson` json NOT NULL,
	`spentJson` json NOT NULL,
	`mode` enum('live','mock') NOT NULL DEFAULT 'mock',
	`promptHash` varchar(64) NOT NULL,
	`stateJson` json,
	`cancelRequested` boolean NOT NULL DEFAULT false,
	`errorCode` varchar(64),
	`errorMessage` text,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`finishedAt` timestamp,
	CONSTRAINT `agent_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_sources` (
	`id` varchar(64) NOT NULL,
	`runId` varchar(64) NOT NULL,
	`sourceType` varchar(64) NOT NULL,
	`externalId` varchar(300),
	`url` varchar(2000),
	`title` text NOT NULL,
	`authorsJson` json NOT NULL,
	`year` int,
	`venue` varchar(500),
	`doi` varchar(300),
	`abstract` text,
	`rawJson` json NOT NULL,
	`retrievedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_sources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_steps` (
	`id` varchar(64) NOT NULL,
	`runId` varchar(64) NOT NULL,
	`idx` int NOT NULL,
	`modelName` varchar(160) NOT NULL,
	`promptTokens` int NOT NULL,
	`completionTokens` int NOT NULL,
	`latencyMs` int NOT NULL,
	`assistantText` text NOT NULL,
	`finishReason` varchar(64) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_steps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_tool_calls` (
	`id` varchar(64) NOT NULL,
	`runId` varchar(64) NOT NULL,
	`stepId` varchar(64),
	`toolName` varchar(100) NOT NULL,
	`argsJson` json,
	`resultJson` json,
	`resultTruncated` boolean NOT NULL DEFAULT false,
	`permission` enum('read','write','external','publish','destructive') NOT NULL,
	`approvalId` varchar(64),
	`status` varchar(32) NOT NULL,
	`durationMs` int NOT NULL,
	`errorCode` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_tool_calls_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `eval_case_results` (
	`id` varchar(64) NOT NULL,
	`evalRunId` varchar(64) NOT NULL,
	`caseKey` varchar(100) NOT NULL,
	`scoresJson` json,
	`passed` boolean NOT NULL DEFAULT false,
	`notes` text NOT NULL,
	`grader` varchar(100) NOT NULL,
	CONSTRAINT `eval_case_results_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `eval_runs` (
	`id` varchar(64) NOT NULL,
	`agentKey` varchar(64) NOT NULL,
	`gitSha` varchar(64) NOT NULL,
	`adapterMode` enum('live','mock') NOT NULL,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`summaryJson` json,
	CONSTRAINT `eval_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `agent_approvals_run_idx` ON `agent_approvals` (`runId`);--> statement-breakpoint
CREATE INDEX `agent_events_run_seq_idx` ON `agent_events` (`runId`,`seq`);--> statement-breakpoint
CREATE INDEX `agent_memories_owner_scope_idx` ON `agent_memories` (`ownerId`,`scope`);--> statement-breakpoint
CREATE INDEX `agent_outputs_run_idx` ON `agent_outputs` (`runId`);--> statement-breakpoint
CREATE INDEX `agent_runs_owner_started_idx` ON `agent_runs` (`ownerId`,`startedAt`);--> statement-breakpoint
CREATE INDEX `agent_runs_status_idx` ON `agent_runs` (`status`);--> statement-breakpoint
CREATE INDEX `agent_sources_run_idx` ON `agent_sources` (`runId`);--> statement-breakpoint
CREATE INDEX `agent_steps_run_idx_idx` ON `agent_steps` (`runId`,`idx`);--> statement-breakpoint
CREATE INDEX `agent_tool_calls_run_idx` ON `agent_tool_calls` (`runId`);--> statement-breakpoint
CREATE INDEX `eval_case_results_run_idx` ON `eval_case_results` (`evalRunId`);
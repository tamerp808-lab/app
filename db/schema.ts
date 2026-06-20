import {
  mysqlTable,
  mysqlEnum,
  serial,
  bigint,
  varchar,
  text,
  longtext,
  timestamp,
  json,
  index,
} from "drizzle-orm/mysql-core";

// ── Users ─────────────────────────────────────────────────
export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  settings: json("settings").$type<{
    defaultModel?: string;
    apiKeys?: Record<string, string>;
    theme?: string;
    language?: string;
  }>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;

// ── Custom LLM Models (User-defined API endpoints) ────────
export const customModels = mysqlTable("custom_models", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  provider: varchar("provider", { length: 100 }).notNull(),
  apiUrl: varchar("apiUrl", { length: 500 }).notNull(),
  apiKey: varchar("apiKey", { length: 500 }).notNull(),
  modelId: varchar("modelId", { length: 255 }).notNull(),
  isDefault: mysqlEnum("isDefault", ["true", "false"]).default("false").notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("cm_user_idx").on(table.userId)]);

export type CustomModel = typeof customModels.$inferSelect;

// ── Projects (Resumeable work units) ──────────────────────
export const projects = mysqlTable("projects", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  type: mysqlEnum("type", ["software", "webapp", "game", "cli", "library", "other"]).notNull(),
  status: mysqlEnum("status", ["planning", "in_progress", "paused", "completed", "archived"]).default("planning").notNull(),
  path: varchar("path", { length: 500 }),
  gitRemote: varchar("gitRemote", { length: 500 }),
  gitProvider: mysqlEnum("gitProvider", ["github", "gitlab", "none"]).default("none").notNull(),
  metadata: json("metadata").$type<{
    techStack?: string[];
    files?: string[];
    checkpoints?: Array<{ id: string; timestamp: number; description: string }>;
  }>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [index("proj_user_idx").on(table.userId)]);

export type Project = typeof projects.$inferSelect;

// ── Conversations ─────────────────────────────────────────
export const conversations = mysqlTable("conversations", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  projectId: bigint("projectId", { mode: "number", unsigned: true }),
  title: varchar("title", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["active", "archived", "deleted"]).default("active").notNull(),
  model: varchar("model", { length: 255 }).default("openai/gpt-4o-mini"),
  metadata: json("metadata").$type<{
    temperature?: number;
    systemPrompt?: string;
    maxTokens?: number;
  }>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [index("conv_user_idx").on(table.userId)]);

export type Conversation = typeof conversations.$inferSelect;

// ── Messages ──────────────────────────────────────────────
export const messages = mysqlTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: bigint("conversationId", { mode: "number", unsigned: true }).notNull(),
  role: mysqlEnum("role", ["system", "user", "assistant", "tool"]).notNull(),
  content: longtext("content").notNull(),
  toolCalls: json("toolCalls"),
  toolResults: json("toolResults"),
  model: varchar("model", { length: 255 }),
  tokensUsed: bigint("tokensUsed", { mode: "number", unsigned: true }),
  latencyMs: bigint("latencyMs", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("msg_conv_idx").on(table.conversationId)]);

export type Message = typeof messages.$inferSelect;

// ── Hierarchical Memory ───────────────────────────────────
export const memoryNodes = mysqlTable("memory_nodes", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  parentId: bigint("parentId", { mode: "number", unsigned: true }),
  level: mysqlEnum("level", ["episodic", "semantic", "procedural", "conceptual"]).notNull(),
  memKey: varchar("key", { length: 255 }).notNull(),
  content: longtext("content").notNull(),
  embedding: json("embedding"),
  importance: mysqlEnum("importance", ["low", "medium", "high", "critical"]).default("medium").notNull(),
  accessCount: bigint("accessCount", { mode: "number", unsigned: true }).default(0).notNull(),
  lastAccessed: timestamp("lastAccessed").defaultNow().notNull(),
  metadata: json("metadata").$type<{
    tags?: string[];
    source?: string;
    confidence?: number;
  }>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("mem_user_idx").on(table.userId),
  index("mem_level_idx").on(table.level),
  index("mem_key_idx").on(table.memKey),
]);

export type MemoryNode = typeof memoryNodes.$inferSelect;

// ── Agents (Multi-Agent System) ───────────────────────────
export const agents = mysqlTable("agents", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  projectId: bigint("projectId", { mode: "number", unsigned: true }),
  name: varchar("name", { length: 255 }).notNull(),
  role: mysqlEnum("role", ["architect", "developer", "reviewer", "tester", "devops", "researcher", "custom"]).notNull(),
  description: text("description"),
  systemPrompt: longtext("systemPrompt").notNull(),
  model: varchar("model", { length: 255 }).default("openai/gpt-4o-mini"),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  tools: json("tools").$type<string[]>(),
  capabilities: json("capabilities").$type<string[]>(),
  status: mysqlEnum("status", ["active", "idle", "working", "error", "deleted"]).default("idle").notNull(),
  usageCount: bigint("usageCount", { mode: "number", unsigned: true }).default(0).notNull(),
  successRate: varchar("successRate", { length: 10 }).default("100"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [index("agent_user_idx").on(table.userId)]);

export type Agent = typeof agents.$inferSelect;

// ── Self-Learning Log ─────────────────────────────────────
export const learningLog = mysqlTable("learning_log", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  agentId: bigint("agentId", { mode: "number", unsigned: true }),
  type: mysqlEnum("type", ["insight", "correction", "optimization", "pattern", "error_fix"]).notNull(),
  triggerInput: text("trigger").notNull(),
  learning: longtext("learning").notNull(),
  applied: mysqlEnum("applied", ["true", "false"]).default("false").notNull(),
  impact: mysqlEnum("impact", ["low", "medium", "high", "critical"]).default("medium").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("learn_user_idx").on(table.userId)]);

export type LearningLog = typeof learningLog.$inferSelect;

// ── Tool Calls Log ────────────────────────────────────────
export const toolCallsLog = mysqlTable("tool_calls_log", {
  id: serial("id").primaryKey(),
  messageId: bigint("messageId", { mode: "number", unsigned: true }).notNull(),
  toolName: varchar("toolName", { length: 100 }).notNull(),
  toolInput: json("toolInput").notNull(),
  toolOutput: longtext("toolOutput"),
  success: mysqlEnum("success", ["true", "false"]).default("true").notNull(),
  latencyMs: bigint("latencyMs", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("tool_msg_idx").on(table.messageId)]);

export type ToolCallLog = typeof toolCallsLog.$inferSelect;

// ── Live Actions (Visual Action Log) ──────────────────────
export const liveActions = mysqlTable("live_actions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  projectId: bigint("projectId", { mode: "number", unsigned: true }),
  agentId: bigint("agentId", { mode: "number", unsigned: true }),
  type: mysqlEnum("type", [
    "plan_draw", "file_create", "file_edit", "file_delete",
    "code_write", "search_web", "search_files", "shell_exec",
    "git_commit", "git_push", "test_run", "build",
  ]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: longtext("description"),
  visualData: json("visualData").$type<{
    diagram?: string;
    code?: string;
    diff?: { added: number; removed: number };
    fileTree?: string[];
    progress?: number;
    status?: string;
  }>(),
  status: mysqlEnum("status", ["pending", "running", "completed", "failed", "rolled_back"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("la_user_idx").on(table.userId)]);

export type LiveAction = typeof liveActions.$inferSelect;

import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  conversations, messages, agents, projects,
  customModels, memoryNodes, learningLog, liveActions,
} from "@db/schema";
import { callLLM } from "./llm";
import { executeTool, TOOL_DEFINITIONS, formatToolsForLLM } from "../tools/registry";
import { storeMemory, retrieveMemories, getMemoryStats } from "./memory-system";
import {
  createAgentTeam, orchestrateWorkflow, resumeProject,
  saveCheckpoint, getRoleTemplates,
} from "./multi-agent";
import type { LLMMessage } from "./llm";

const toolsForLLM = TOOL_DEFINITIONS.map(t => ({
  type: "function" as const,
  function: { name: t.name, description: t.description, parameters: t.parameters },
}));

const SYSTEM_PROMPT = `You are Nexus AI, an enterprise autonomous agent with access to tools:
${formatToolsForLLM()}
Rules: Think step by step. Use tools when needed. Be precise. Try alternatives on failure. Respond in user's language.`;

export const agentRouter = createRouter({
  // ── Custom Models ──────────────────────────────────────
  customModels: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    return db.select().from(customModels)
      .where(and(eq(customModels.userId, ctx.user.id), eq(customModels.status, "active")))
      .orderBy(desc(customModels.createdAt));
  }),

  addCustomModel: authedQuery
    .input(z.object({
      name: z.string().min(1), provider: z.string(),
      apiUrl: z.string().url(), apiKey: z.string(),
      modelId: z.string(), isDefault: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      if (input.isDefault) {
        await db.update(customModels).set({ isDefault: "false" })
          .where(eq(customModels.userId, ctx.user.id));
      }
      const r = await db.insert(customModels).values({
        userId: ctx.user.id, ...input,
        isDefault: input.isDefault ? "true" : "false",
      });
      return { id: Number(r[0].insertId) };
    }),

  deleteCustomModel: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(customModels).set({ status: "inactive" })
        .where(and(eq(customModels.id, input.id), eq(customModels.userId, ctx.user.id)));
      return { success: true };
    }),

  // ── Projects ───────────────────────────────────────────
  projects: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(projects)
      .where(eq(projects.userId, ctx.user.id))
      .orderBy(desc(projects.updatedAt));
  }),

  createProject: authedQuery
    .input(z.object({
      name: z.string(), description: z.string().optional(),
      type: z.enum(["software", "webapp", "game", "cli", "library", "other"]),
      path: z.string().optional(), gitRemote: z.string().optional(),
      gitProvider: z.enum(["github", "gitlab", "none"]).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const r = await db.insert(projects).values({
        userId: ctx.user.id, ...input,
        gitProvider: input.gitProvider || "none",
      });
      return { id: Number(r[0].insertId) };
    }),

  resumeProject: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return resumeProject(input.id);
    }),

  saveCheckpoint: authedQuery
    .input(z.object({ projectId: z.number(), description: z.string(), state: z.string().optional() }))
    .mutation(async ({ input }) => {
      await saveCheckpoint(input.projectId, input.description, input.state ? JSON.parse(input.state) : null);
      return { success: true };
    }),

  // ── Conversations ──────────────────────────────────────
  conversations: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(conversations)
      .where(and(eq(conversations.userId, ctx.user.id), eq(conversations.status, "active")))
      .orderBy(desc(conversations.updatedAt));
  }),

  conversationById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const conv = await db.select().from(conversations)
        .where(and(eq(conversations.id, input.id), eq(conversations.userId, ctx.user.id)))
        .limit(1);
      if (!conv[0]) return null;
      const msgs = await db.select().from(messages)
        .where(eq(messages.conversationId, input.id))
        .orderBy(messages.createdAt);
      return { ...conv[0], messages: msgs };
    }),

  createConversation: authedQuery
    .input(z.object({ title: z.string(), projectId: z.number().optional(), model: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const r = await getDb().insert(conversations).values({
        userId: ctx.user.id, title: input.title,
        projectId: input.projectId,
        model: input.model || "openai/gpt-4o-mini",
      });
      return { id: Number(r[0].insertId) };
    }),

  deleteConversation: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(conversations).set({ status: "deleted" })
        .where(and(eq(conversations.id, input.id), eq(conversations.userId, ctx.user.id)));
      return { success: true };
    }),

  // ── Chat ───────────────────────────────────────────────
  chat: authedQuery
    .input(z.object({
      conversationId: z.number(), message: z.string().min(1),
      model: z.string().optional(), enableTools: z.boolean().optional().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const start = Date.now();

      const conv = await db.select().from(conversations)
        .where(and(eq(conversations.id, input.conversationId), eq(conversations.userId, ctx.user.id)))
        .limit(1);
      if (!conv[0]) throw new Error("Not found");

      // Save user message
      await db.insert(messages).values({
        conversationId: input.conversationId, role: "user", content: input.message,
      });

      // Get memory context
      const mems = await retrieveMemories(ctx.user.id, input.message, undefined, 5);
      const memContext = mems.map(m => `${m.memKey}: ${m.content}`).join("\n");

      // Build messages
      const prev = await db.select().from(messages)
        .where(eq(messages.conversationId, input.conversationId))
        .orderBy(messages.createdAt).limit(50);

      const llmMsgs: LLMMessage[] = [
        ...prev.map(m => ({ role: m.role as LLMMessage["role"], content: m.content })),
        { role: "user", content: input.message },
      ];

      const model = input.model || conv[0].model || "openai/gpt-4o-mini";
      const resp = await callLLM(llmMsgs, {
        model, systemPrompt: SYSTEM_PROMPT + (memContext ? `\n\nRelevant Memory:\n${memContext}` : ""),
        enableTools: input.enableTools, toolDefinitions: input.enableTools ? toolsForLLM : undefined,
      });

      let content = resp.content;
      const toolCallsSaved: Array<Record<string, unknown>> = [];

      // Execute tool calls
      if (resp.toolCalls?.length) {
        for (const tc of resp.toolCalls) {
          const result = await executeTool({ name: tc.function.name, arguments: tc.function.arguments });
          toolCallsSaved.push({
            name: tc.function.name, input: tc.function.arguments,
            output: result.output || result.error, success: result.success, latencyMs: result.latencyMs,
          });

          // Store as live action
          const actionType = mapToolToAction(tc.function.name) as "search_web" | "search_files" | "shell_exec" | "file_create" | "file_edit" | "code_write" | "git_commit" | "git_push" | "test_run" | "build" | "plan_draw" | "file_delete";
          await db.insert(liveActions).values({
            userId: ctx.user.id, type: actionType,
            title: `${tc.function.name}`, description: result.output || result.error || "",
            visualData: { status: result.success ? "completed" : "failed", progress: 100 },
            status: result.success ? "completed" : "failed",
          });
        }

        // Second LLM call with results
        const final = await callLLM([
          ...llmMsgs, { role: "assistant", content },
          ...toolCallsSaved.map(t => ({
            role: "tool" as const,
            content: t.success ? `Result: ${t.output}` : `Error: ${t.output}`,
          })),
        ], { model, systemPrompt: SYSTEM_PROMPT });
        content = final.content;
      }

      // Save assistant message
      await db.insert(messages).values({
        conversationId: input.conversationId, role: "assistant", content,
        model: resp.model, tokensUsed: resp.tokensUsed,
        latencyMs: Date.now() - start, toolResults: toolCallsSaved as never,
      });

      // Store in episodic memory
      await storeMemory({
        userId: ctx.user.id, level: "episodic",
        key: `chat:${input.message.substring(0, 50)}`,
        content: `Q: ${input.message}\nA: ${content.substring(0, 500)}`,
        importance: "medium", tags: ["conversation"],
      });

      return { content, model: resp.model, tokensUsed: resp.tokensUsed, latencyMs: Date.now() - start, toolCalls: toolCallsSaved };
    }),

  // ── Memory ─────────────────────────────────────────────
  memories: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(memoryNodes)
      .where(eq(memoryNodes.userId, ctx.user.id))
      .orderBy(desc(memoryNodes.createdAt)).limit(50);
  }),

  memoryStats: authedQuery.query(async ({ ctx }) => {
    return getMemoryStats(ctx.user.id);
  }),

  // ── Multi-Agent ────────────────────────────────────────
  agents: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(agents)
      .where(and(eq(agents.userId, ctx.user.id), eq(agents.status, "active")))
      .orderBy(desc(agents.createdAt));
  }),

  createAgent: authedQuery
    .input(z.object({
      name: z.string(), role: z.string(), systemPrompt: z.string(),
      model: z.string().optional(), tools: z.array(z.string()).optional(),
      projectId: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const r = await getDb().insert(agents).values({
        userId: ctx.user.id, projectId: input.projectId,
        name: input.name, role: input.role as AgentRole,
        systemPrompt: input.systemPrompt,
        model: input.model || "openai/gpt-4o-mini",
        tools: input.tools || ["web_search", "file_ops", "code_runner"],
      });
      return { id: Number(r[0].insertId) };
    }),

  createAgentTeam: authedQuery
    .input(z.object({ projectId: z.number(), roles: z.array(z.string()) }))
    .mutation(async ({ ctx, input }) => {
      const ids = await createAgentTeam(ctx.user.id, input.projectId, input.roles);
      return { ids };
    }),

  runMultiAgent: authedQuery
    .input(z.object({ projectId: z.number(), task: z.string(), agentIds: z.array(z.number()) }))
    .mutation(async ({ ctx, input }) => {
      return orchestrateWorkflow(ctx.user.id, input.projectId, input.task, input.agentIds);
    }),

  roleTemplates: authedQuery.query(() => getRoleTemplates()),

  // ── Learning Log ───────────────────────────────────────
  learningLog: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(learningLog)
      .where(eq(learningLog.userId, ctx.user.id))
      .orderBy(desc(learningLog.createdAt)).limit(50);
  }),

  // ── Live Actions ───────────────────────────────────────
  liveActions: authedQuery.query(async ({ ctx }) => {
    return getDb().select().from(liveActions)
      .where(eq(liveActions.userId, ctx.user.id))
      .orderBy(desc(liveActions.createdAt)).limit(50);
  }),

  // ── Tools ──────────────────────────────────────────────
  tools: publicQuery.query(() =>
    TOOL_DEFINITIONS.map(t => ({ name: t.name, description: t.description, parameters: t.parameters }))
  ),
});

function mapToolToAction(toolName: string): string {
  const map: Record<string, string> = {
    web_search: "search_web", file_read: "search_files", file_write: "file_create",
    file_list: "search_files", shell_exec: "shell_exec", code_run: "code_write",
    math_calculate: "code_write",
  };
  return map[toolName] || "shell_exec";
}

type AgentRole = "architect" | "developer" | "reviewer" | "tester" | "devops" | "researcher" | "custom";

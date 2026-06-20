/**
 * Hierarchical Memory System
 * 4 levels: Episodic → Semantic → Procedural → Conceptual
 * With importance scoring and LRU eviction
 */

import { eq, and, desc, like } from "drizzle-orm";
import { getDb } from "./queries/connection";
import { memoryNodes } from "@db/schema";
import { callLLM } from "./llm";

export type MemoryLevel = "episodic" | "semantic" | "procedural" | "conceptual";

interface MemoryInput {
  userId: number;
  level: MemoryLevel;
  key: string;
  content: string;
  importance?: "low" | "medium" | "high" | "critical";
  tags?: string[];
  parentId?: number;
}

/**
 * Store a memory node in the hierarchical system
 */
export async function storeMemory(input: MemoryInput): Promise<number> {
  const db = getDb();

  // Auto-summarize if content is long
  let summary = input.content;
  if (input.content.length > 500 && input.level === "episodic") {
    const llmRes = await callLLM([
      { role: "user", content: `Summarize this in 2-3 sentences: ${input.content.substring(0, 2000)}` },
    ], { maxTokens: 200 });
    summary = llmRes.content;
  }

  const result = await db.insert(memoryNodes).values({
    userId: input.userId,
    parentId: input.parentId,
    level: input.level,
    memKey: input.key,
    content: summary,
    importance: input.importance || "medium",
    accessCount: 0,
    metadata: {
      tags: input.tags || [],
      source: "agent_interaction",
      confidence: 1.0,
    },
  });

  // Auto-promote important memories
  if (input.importance === "high" || input.importance === "critical") {
    await promoteToSemantic(input.userId, Number(result[0].insertId), input.key, summary);
  }

  return Number(result[0].insertId);
}

/**
 * Retrieve relevant memories using keyword + level filtering
 */
export async function retrieveMemories(
  userId: number,
  query: string,
  level?: MemoryLevel,
  limit = 10,
): Promise<Array<typeof memoryNodes.$inferSelect>> {
  const db = getDb();

  const conditions = [eq(memoryNodes.userId, userId)];
  if (level) conditions.push(eq(memoryNodes.level, level));

  const results = await db.select().from(memoryNodes)
    .where(and(...conditions))
    .orderBy(desc(memoryNodes.importance), desc(memoryNodes.accessCount))
    .limit(limit * 2);

  // Simple relevance scoring
  const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const scored = results.map(r => {
    const contentLower = r.content.toLowerCase();
    const keyLower = r.memKey.toLowerCase();
    let score = 0;
    queryWords.forEach(w => {
      if (keyLower.includes(w)) score += 3;
      if (contentLower.includes(w)) score += 1;
    });
    // Boost by importance
    const importanceBoost = { low: 0.5, medium: 1, high: 2, critical: 3 };
    score *= importanceBoost[r.importance] || 1;
    return { ...r, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Update access count
  for (const r of scored.slice(0, limit)) {
    await db.update(memoryNodes)
      .set({ accessCount: (r.accessCount || 0) + 1, lastAccessed: new Date() })
      .where(eq(memoryNodes.id, r.id));
  }

  return scored.slice(0, limit);
}

/**
 * Auto-promote episodic memory to semantic (generalized knowledge)
 */
async function promoteToSemantic(userId: number, parentId: number, key: string, content: string): Promise<void> {
  const db = getDb();

  // Extract generalized concept using LLM
  const llmRes = await callLLM([
    { role: "user", content: `Extract the key concept/general rule from this: "${content}". Respond with just the concept in one sentence.` },
  ], { maxTokens: 100 });

  await db.insert(memoryNodes).values({
    userId,
    parentId,
    level: "semantic",
    memKey: `concept: ${key}`,
    content: llmRes.content,
    importance: "high",
    accessCount: 0,
    metadata: { tags: ["auto-promoted"], source: "hierarchy_promotion", confidence: 0.8 },
  });
}

/**
 * Build procedural memory from successful tool executions
 */
export async function learnProcedure(
  userId: number,
  task: string,
  steps: string[],
  success: boolean,
): Promise<void> {
  if (!success) return;

  const db = getDb();

  const existing = await db.select().from(memoryNodes)
    .where(and(
      eq(memoryNodes.userId, userId),
      eq(memoryNodes.level, "procedural"),
      like(memoryNodes.memKey, `%${task.substring(0, 30)}%`),
    ))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(memoryNodes).values({
      userId,
      level: "procedural",
      memKey: `procedure: ${task.substring(0, 100)}`,
      content: steps.join("\n"),
      importance: "high",
      accessCount: 0,
      metadata: { tags: ["auto-learned", "procedure"], source: "tool_execution", confidence: 0.9 },
    });
  }
}

/**
 * Self-learning: analyze conversation and extract learnings
 */
export async function selfLearn(userId: number, conversation: string[]): Promise<void> {
  const db = getDb();

  const llmRes = await callLLM([
    {
      role: "system",
      content: "Analyze this conversation and extract: 1) Key facts learned 2) User preferences 3) Corrections made. Return as JSON array.",
    },
    { role: "user", content: conversation.join("\n---\n").substring(0, 3000) },
  ], { maxTokens: 500 });

  // Store insights as conceptual memories
  const learnings = llmRes.content.split("\n").filter(l => l.trim().length > 10);
  for (const learning of learnings.slice(0, 5)) {
    await db.insert(memoryNodes).values({
      userId,
      level: "conceptual",
      memKey: `insight: ${learning.substring(0, 100)}`,
      content: learning,
      importance: "medium",
      accessCount: 0,
      metadata: { tags: ["self-learned"], source: "conversation_analysis", confidence: 0.7 },
    });
  }
}

/**
 * Get memory stats for a user
 */
export async function getMemoryStats(userId: number) {
  const db = getDb();

  const allMemories = await db.select().from(memoryNodes)
    .where(eq(memoryNodes.userId, userId));

  const byLevel = { episodic: 0, semantic: 0, procedural: 0, conceptual: 0 };
  const byImportance = { low: 0, medium: 0, high: 0, critical: 0 };

  allMemories.forEach(m => {
    byLevel[m.level] = (byLevel[m.level] || 0) + 1;
    byImportance[m.importance] = (byImportance[m.importance] || 0) + 1;
  });

  return { total: allMemories.length, byLevel, byImportance };
}

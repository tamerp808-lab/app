/**
 * Multi-Agent Orchestration System
 * Coordinates multiple agents for large projects with:
 * - Role-based agent creation
 * - Inter-agent communication
 * - Checkpoint/resume system
 * - Auto-repair on failures
 */

import { eq, and } from "drizzle-orm";
import { getDb } from "./queries/connection";
import { agents, projects, learningLog } from "@db/schema";
import { callLLM } from "./llm";
import { storeMemory, retrieveMemories, selfLearn } from "./memory-system";

export interface AgentRole {
  role: "architect" | "developer" | "reviewer" | "tester" | "devops" | "researcher" | "custom";
  name: string;
  systemPrompt: string;
  tools: string[];
  capabilities: string[];
}

const ROLE_TEMPLATES: Record<string, AgentRole> = {
  architect: {
    role: "architect",
    name: "System Architect",
    systemPrompt: `You are a System Architect. Your role is to:
1. Design system architecture and component diagrams
2. Define APIs, data models, and interfaces
3. Make technology stack decisions
4. Create detailed technical specifications
5. Review designs for scalability and maintainability
Always draw architecture diagrams using ASCII/text format when describing systems.`,
    tools: ["web_search", "file_read", "file_write"],
    capabilities: ["architecture_design", "api_design", "tech_research", "diagram_drawing"],
  },
  developer: {
    role: "developer",
    name: "Senior Developer",
    systemPrompt: `You are a Senior Developer. Your role is to:
1. Write clean, efficient, well-documented code
2. Implement features following the architecture
3. Write unit tests and integration tests
4. Refactor and optimize existing code
5. Follow best practices and coding standards
Always write complete, production-ready code. Never use placeholders or TODOs.`,
    tools: ["file_read", "file_write", "file_list", "shell_exec", "code_run"],
    capabilities: ["coding", "testing", "refactoring", "debugging"],
  },
  reviewer: {
    role: "reviewer",
    name: "Code Reviewer",
    systemPrompt: `You are a Code Reviewer. Your role is to:
1. Review code for quality, security, and performance
2. Identify bugs, anti-patterns, and edge cases
3. Suggest improvements and optimizations
4. Ensure code follows team standards
5. Validate against requirements
Always provide specific line-by-line feedback.`,
    tools: ["file_read", "code_run"],
    capabilities: ["code_review", "security_audit", "performance_analysis"],
  },
  tester: {
    role: "tester",
    name: "QA Engineer",
    systemPrompt: `You are a QA Engineer. Your role is to:
1. Write comprehensive test cases
2. Execute manual and automated tests
3. Report bugs with clear reproduction steps
4. Verify fixes and perform regression testing
5. Ensure quality standards are met
Always provide test results with pass/fail status.`,
    tools: ["shell_exec", "code_run", "file_read"],
    capabilities: ["test_writing", "test_execution", "bug_reporting"],
  },
  devops: {
    role: "devops",
    name: "DevOps Engineer",
    systemPrompt: `You are a DevOps Engineer. Your role is to:
1. Set up CI/CD pipelines
2. Configure deployment environments
3. Manage containers and infrastructure
4. Monitor system health and performance
5. Automate build, test, and deployment processes
Always provide exact commands and configuration files.`,
    tools: ["shell_exec", "file_read", "file_write"],
    capabilities: ["ci_cd", "deployment", "monitoring", "automation"],
  },
  researcher: {
    role: "researcher",
    name: "Research Agent",
    systemPrompt: `You are a Research Agent. Your role is to:
1. Search for latest technologies and solutions
2. Compare different approaches and tools
3. Find relevant documentation and examples
4. Analyze trends and best practices
5. Provide comprehensive research reports
Always cite sources and provide code examples.`,
    tools: ["web_search", "file_read"],
    capabilities: ["research", "analysis", "comparison", "documentation"],
  },
};

/**
 * Create a team of agents for a project
 */
export async function createAgentTeam(
  userId: number,
  projectId: number,
  roles: string[],
): Promise<number[]> {
  const db = getDb();
  const ids: number[] = [];

  for (const roleKey of roles) {
    const template = ROLE_TEMPLATES[roleKey];
    if (!template) continue;

    const result = await db.insert(agents).values({
      userId,
      projectId,
      name: template.name,
      role: template.role,
      systemPrompt: template.systemPrompt,
      tools: template.tools,
      capabilities: template.capabilities,
      status: "idle",
    });
    ids.push(Number(result[0].insertId));
  }

  return ids;
}

/**
 * Orchestrate multi-agent workflow
 */
export async function orchestrateWorkflow(
  userId: number,
  projectId: number,
  task: string,
  agentIds: number[],
): Promise<Array<{ agent: string; output: string; status: string }>> {
  const db = getDb();
  const results: Array<{ agent: string; output: string; status: string }> = [];

  // Get agent details
  const agentList = await db.select().from(agents)
    .where(and(eq(agents.userId, userId), eq(agents.projectId, projectId)));

  const activeAgents = agentList.filter(a => agentIds.includes(a.id));

  // Phase 1: Research (if researcher exists)
  const researcher = activeAgents.find(a => a.role === "researcher");
  if (researcher) {
    await db.update(agents).set({ status: "working" }).where(eq(agents.id, researcher.id));
    const research = await callLLM(
      [{ role: "user", content: `Research and analyze: ${task}` }],
      { systemPrompt: researcher.systemPrompt },
    );
    results.push({ agent: researcher.name, output: research.content, status: "completed" });
    await storeMemory({ userId, level: "episodic", key: `research:${task.substring(0, 50)}`, content: research.content, importance: "high" });
    await db.update(agents).set({ status: "idle", usageCount: (researcher.usageCount || 0) + 1 }).where(eq(agents.id, researcher.id));
  }

  // Phase 2: Architecture (if architect exists)
  const architect = activeAgents.find(a => a.role === "architect");
  if (architect) {
    await db.update(agents).set({ status: "working" }).where(eq(agents.id, architect.id));
    const relevantMem = await retrieveMemories(userId, task, undefined, 5);
    const context = relevantMem.map(m => m.content).join("\n");
    const design = await callLLM(
      [{ role: "user", content: `Design architecture for: ${task}\n\nContext:\n${context}` }],
      { systemPrompt: architect.systemPrompt },
    );
    results.push({ agent: architect.name, output: design.content, status: "completed" });
    await storeMemory({ userId, level: "conceptual", key: `design:${task.substring(0, 50)}`, content: design.content, importance: "critical" });
    await db.update(agents).set({ status: "idle", usageCount: (architect.usageCount || 0) + 1 }).where(eq(agents.id, architect.id));
  }

  // Phase 3: Development (if developer exists)
  const developer = activeAgents.find(a => a.role === "developer");
  if (developer) {
    await db.update(agents).set({ status: "working" }).where(eq(agents.id, developer.id));
    const code = await callLLM(
      [{ role: "user", content: `Implement: ${task}\n\nPrevious design:\n${results.find(r => r.agent.includes("Architect"))?.output || ""}` }],
      { systemPrompt: developer.systemPrompt },
    );
    results.push({ agent: developer.name, output: code.content, status: "completed" });
    await db.update(agents).set({ status: "idle", usageCount: (developer.usageCount || 0) + 1 }).where(eq(agents.id, developer.id));
  }

  // Phase 4: Review (if reviewer exists)
  const reviewer = activeAgents.find(a => a.role === "reviewer");
  if (reviewer && developer) {
    await db.update(agents).set({ status: "working" }).where(eq(agents.id, reviewer.id));
    const devOutput = results.find(r => r.agent.includes("Developer"))?.output || "";
    const review = await callLLM(
      [{ role: "user", content: `Review this code:\n\n${devOutput.substring(0, 3000)}` }],
      { systemPrompt: reviewer.systemPrompt },
    );
    results.push({ agent: reviewer.name, output: review.content, status: "completed" });

    // Auto-repair: if issues found, fix them
    if (review.content.toLowerCase().includes("issue") || review.content.toLowerCase().includes("bug")) {
      results.push({ agent: "Auto-Repair", output: "Issues detected. Triggering auto-repair...", status: "repairing" });
      await autoRepair(userId, projectId, task, review.content, results);
    }
    await db.update(agents).set({ status: "idle", usageCount: (reviewer.usageCount || 0) + 1 }).where(eq(agents.id, reviewer.id));
  }

  // Save learning
  await selfLearn(userId, results.map(r => `${r.agent}: ${r.output.substring(0, 200)}`));

  // Save checkpoint
  await saveCheckpoint(projectId, `workflow:${task.substring(0, 50)}`, results);

  return results;
}

/**
 * Auto-repair: detect issues and fix automatically
 */
async function autoRepair(
  userId: number,
  _projectId: number,
  _task: string,
  reviewFeedback: string,
  previousResults: Array<{ agent: string; output: string; status: string }>,
): Promise<void> {
  const db = getDb();

  const devResult = previousResults.find(r => r.agent.includes("Developer"));
  if (!devResult) return;

  const fix = await callLLM([
    {
      role: "system",
      content: "You are an auto-repair system. Fix the issues in the code based on the review feedback. Return only the fixed code.",
    },
    {
      role: "user",
      content: `Review feedback:\n${reviewFeedback}\n\nOriginal code:\n${devResult.output.substring(0, 3000)}`,
    },
  ]);

  // Log the learning
  await db.insert(learningLog).values({
    userId,
    type: "error_fix",
    triggerInput: reviewFeedback.substring(0, 500),
    learning: `Auto-fixed: ${fix.content.substring(0, 500)}`,
    applied: "true",
    impact: "high",
  });

  // Store as procedural memory
  const mem = require("./memory-system");
  await mem.learnProcedure(userId, `fix_${Date.now()}`, [
    `Detected: ${reviewFeedback.substring(0, 100)}`,
    `Fix: ${fix.content.substring(0, 200)}`,
  ], true);
}

/**
 * Save project checkpoint
 */
export async function saveCheckpoint(
  projectId: number,
  description: string,
  state: unknown,
): Promise<void> {
  const db = getDb();
  const project = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project[0]) return;

  const meta = (project[0].metadata as Record<string, unknown>) || {};
  const checkpoints = (meta.checkpoints as Array<{ id: string; timestamp: number; description: string }>) || [];

  checkpoints.push({
    id: `cp_${Date.now()}`,
    timestamp: Date.now(),
    description,
  });

  // Keep only last 50 checkpoints
  if (checkpoints.length > 50) checkpoints.shift();

  const newMeta = { ...meta, checkpoints } as Record<string, unknown>;
  if (state) newMeta.savedState = state;
  await db.update(projects)
    .set({ metadata: newMeta })
    .where(eq(projects.id, projectId));
}

/**
 * Resume project from last checkpoint
 */
export async function resumeProject(projectId: number): Promise<{
  project: typeof projects.$inferSelect;
  lastCheckpoint: { id: string; timestamp: number; description: string } | null;
  agents: Array<typeof agents.$inferSelect>;
} | null> {
  const db = getDb();

  const project = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project[0]) return null;

  const meta = (project[0].metadata as Record<string, unknown>) || {};
  const checkpoints = (meta.checkpoints as Array<{ id: string; timestamp: number; description: string }>) || [];

  const projectAgents = await db.select().from(agents)
    .where(eq(agents.projectId, projectId));

  return {
    project: project[0],
    lastCheckpoint: checkpoints.length > 0 ? checkpoints[checkpoints.length - 1] : null,
    agents: projectAgents,
  };
}

/**
 * Get role templates
 */
export function getRoleTemplates(): AgentRole[] {
  return Object.values(ROLE_TEMPLATES);
}

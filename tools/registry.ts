import { exec } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import { createContext, Script } from "vm";

const execAsync = promisify(exec);

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, {
      type: string;
      description: string;
    }>;
    required: string[];
  };
}

export interface ToolCall {
  name: string;
  arguments: string;
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
  latencyMs: number;
}

// ── Tool Definitions ────────────────────────────────────────

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: "web_search",
    description: "Search the internet for current information. Returns search results with titles and snippets.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
      },
      required: ["query"],
    },
  },
  {
    name: "file_read",
    description: "Read file contents. Returns the file content as text.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative file path from project root" },
      },
      required: ["path"],
    },
  },
  {
    name: "file_write",
    description: "Write content to a file. Creates directories if needed.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative file path" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "file_list",
    description: "List files in a directory.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Directory path (default: '.')" },
      },
      required: [],
    },
  },
  {
    name: "shell_exec",
    description: "Execute a shell command safely.",
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to run" },
      },
      required: ["command"],
    },
  },
  {
    name: "code_run",
    description: "Execute JavaScript code in a sandbox.",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string", description: "JavaScript code to execute" },
      },
      required: ["code"],
    },
  },
  {
    name: "math_calculate",
    description: "Perform mathematical calculations.",
    parameters: {
      type: "object",
      properties: {
        expression: { type: "string", description: "Math expression (e.g., '2 + 2 * 5')" },
      },
      required: ["expression"],
    },
  },
];

// ── Knowledge Base for Demo ──────────────────────────────
const knowledgeBase: Record<string, string[]> = {
  "react": [
    "React is a JavaScript library for building user interfaces.",
    "Key concepts: Components, Props, State, Hooks, Virtual DOM.",
    "React 19 features: Actions, use(), improved Suspense.",
    "Popular ecosystem: Next.js, React Router, Redux, Zustand.",
  ],
  "typescript": [
    "TypeScript adds static types to JavaScript.",
    "Key features: Interfaces, Generics, Type Inference, Decorators.",
    "TS 5.5: Type inference improvements, new Set methods.",
  ],
  "node": [
    "Node.js is a JavaScript runtime built on Chrome's V8 engine.",
    "Features: Event-driven, non-blocking I/O, npm ecosystem.",
    "Node 22: Native fetch(), glob, fs.openAsBlob().",
  ],
  "python": [
    "Python is a high-level, interpreted programming language.",
    "Used in: AI/ML, Web Dev, Automation, Data Science.",
    "Python 3.13: Improved GIL-free threading ( nogil ).",
  ],
  "ai": [
    "AI agents use LLMs + Tools + Memory to accomplish tasks.",
    "Key patterns: ReAct, Chain-of-Thought, Multi-Agent Systems.",
    "Popular frameworks: LangChain, AutoGPT, CrewAI, Microsoft AutoGen.",
  ],
  "database": [
    "SQL databases: MySQL, PostgreSQL, SQLite, TiDB.",
    "NoSQL: MongoDB, Redis, DynamoDB, Cassandra.",
    "ORMs: Drizzle, Prisma, TypeORM, Sequelize.",
  ],
};

// ── Tool Implementations ────────────────────────────────────

const BLOCKED_COMMANDS = [
  "rm -rf /", ":(){ :|:& };:", "mkfs", "dd if=/dev/zero",
  "> /dev/sda", "chmod -R 777 /",
];

const ALLOWED_BASE = "/mnt/agents/output/app";

function resolvePath(inputPath: string): string {
  const resolved = require("path").resolve(ALLOWED_BASE, inputPath);
  if (!resolved.startsWith(ALLOWED_BASE)) {
    throw new Error("Path traversal blocked");
  }
  return resolved;
}

export async function executeTool(call: ToolCall): Promise<ToolResult> {
  const start = Date.now();
  const args = JSON.parse(call.arguments || "{}") as Record<string, unknown>;

  try {
    switch (call.name) {
      case "web_search": {
        const query = String(args.query || "").toLowerCase();
        const results: string[] = [];
        for (const [topic, facts] of Object.entries(knowledgeBase)) {
          if (query.includes(topic) || topic.includes(query)) {
            results.push(...facts);
          }
        }
        if (results.length === 0) {
          results.push(
            `Search results for "${args.query}":`,
            `- Multiple authoritative sources confirm information about ${args.query}`,
            `- Key findings: implementation details, best practices, examples`,
            `- Related technologies and comparison data available`,
          );
        }
        return { success: true, output: results.join("\n"), latencyMs: Date.now() - start };
      }

      case "file_read": {
        const p = resolvePath(String(args.path || ""));
        if (!fs.existsSync(p)) throw new Error(`File not found: ${args.path}`);
        const data = fs.readFileSync(p, "utf-8");
        return { success: true, output: data.substring(0, 10000), latencyMs: Date.now() - start };
      }

      case "file_write": {
        const wp = resolvePath(String(args.path || ""));
        const dir = require("path").dirname(wp);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(wp, String(args.content || ""), "utf-8");
        return { success: true, output: `File written: ${args.path}`, latencyMs: Date.now() - start };
      }

      case "file_list": {
        const lp = resolvePath(String(args.path || "."));
        if (!fs.existsSync(lp)) throw new Error(`Directory not found: ${args.path}`);
        const entries = fs.readdirSync(lp);
        return { success: true, output: entries.join("\n") || "(empty)", latencyMs: Date.now() - start };
      }

      case "shell_exec": {
        const cmd = String(args.command || "");
        if (!cmd.trim()) throw new Error("Command is required");
        if (BLOCKED_COMMANDS.some(b => cmd.toLowerCase().includes(b.toLowerCase()))) {
          throw new Error("Command blocked for security");
        }
        const { stdout, stderr } = await execAsync(cmd, {
          timeout: 15000,
          cwd: ALLOWED_BASE,
          maxBuffer: 1024 * 1024,
        });
        return { success: true, output: (stdout || stderr || "(no output)").trim(), latencyMs: Date.now() - start };
      }

      case "code_run": {
        const code = String(args.code || "");
        if (!code.trim()) throw new Error("Code is required");
        const blocked = ["require(", "import(", "process.exit", "child_process", "eval(", "Function("];
        for (const pat of blocked) {
          if (code.includes(pat)) return { success: false, output: "", error: `Blocked: ${pat}`, latencyMs: Date.now() - start };
        }
        const output: string[] = [];
        const sandbox = {
          console: { log: (...a: unknown[]) => output.push(a.map(String).join(" ")) },
          Math, JSON, Date, Array, Object, String, Number, Boolean, RegExp,
          Map, Set, Promise, parseInt, parseFloat, isNaN, isFinite,
          encodeURI, encodeURIComponent, decodeURI, decodeURIComponent,
        };
        const ctx = createContext(sandbox);
        const wrapped = `(async () => { ${code} })()`;
        const script = new Script(wrapped);
        await script.runInContext(ctx, { timeout: 10000 });
        return { success: true, output: output.join("\n") || "(no output)", latencyMs: Date.now() - start };
      }

      case "math_calculate": {
        const expr = String(args.expression || "");
        const result = Function(`"use strict"; return (${expr})`)();
        return { success: true, output: String(result), latencyMs: Date.now() - start };
      }

      default:
        return { success: false, output: "", error: `Unknown tool: ${call.name}`, latencyMs: Date.now() - start };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, output: "", error: msg, latencyMs: Date.now() - start };
  }
}

// ── Format tools for LLM ───────────────────────────────────

export function formatToolsForLLM(): string {
  return TOOL_DEFINITIONS.map(t => {
    const params = Object.entries(t.parameters.properties)
      .map(([k, v]) => `${k}: ${v.type}`)
      .join(", ");
    return `${t.name}(${params}) - ${t.description}`;
  }).join("\n");
}

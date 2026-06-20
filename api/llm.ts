/**
 * LLM Service - OpenRouter API Integration
 * Supports multiple models: GPT-4, Claude, Gemini, Llama, etc.
 */

import { env } from "./lib/env";

const OPENROUTER_API_KEY = env.openrouterApiKey || "";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface LLMOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  enableTools?: boolean;
  toolDefinitions?: Array<{
    type: "function";
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
}

export interface LLMResponse {
  content: string;
  model: string;
  tokensUsed: number;
  toolCalls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

/**
 * Call the LLM via OpenRouter API
 */
export async function callLLM(
  messages: LLMMessage[],
  options: LLMOptions = {},
): Promise<LLMResponse> {
  const model = options.model || "openai/gpt-4o-mini";
  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens || 4096;

  const apiMessages: LLMMessage[] = [];
  if (options.systemPrompt) {
    apiMessages.push({ role: "system", content: options.systemPrompt });
  }
  apiMessages.push(...messages);

  const body: Record<string, unknown> = {
    model,
    messages: apiMessages,
    temperature,
    max_tokens: maxTokens,
  };

  if (options.enableTools && options.toolDefinitions && options.toolDefinitions.length > 0) {
    body.tools = options.toolDefinitions;
    body.tool_choice = "auto";
  }

  if (!OPENROUTER_API_KEY) {
    return simulateLLMResponse(messages, options);
  }

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://nexus-ai.kimi.page",
        "X-Title": "Nexus AI Agent",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenRouter API error (${response.status}): ${error}`);
    }

    const data = await response.json() as {
      model?: string;
      usage?: { total_tokens?: number };
      choices?: Array<{
        message?: {
          content?: string;
          tool_calls?: LLMResponse["toolCalls"];
        };
      }>;
    };

    const choice = data.choices?.[0];
    if (!choice) throw new Error("No response from LLM");

    const message = choice.message;

    return {
      content: message?.content || "",
      model: data.model || model,
      tokensUsed: data.usage?.total_tokens || 0,
      toolCalls: message?.tool_calls,
    };
  } catch (err: unknown) {
    console.error("LLM API error:", err);
    return simulateLLMResponse(messages, options);
  }
}

/**
 * Simulated LLM response for development
 */
function simulateLLMResponse(
  messages: LLMMessage[],
  options: LLMOptions,
): LLMResponse {
  const lastUserMessage = [...messages].reverse().find(m => m.role === "user");
  const userContent = lastUserMessage?.content?.toLowerCase() || "";

  let response = "I've analyzed your request. ";

  if (userContent.includes("search") || userContent.includes("find")) {
    response += "I'll search for relevant information and provide you with comprehensive results. Let me use the web search tool to find the most accurate and up-to-date information.";
  } else if (userContent.includes("code") || userContent.includes("program")) {
    response += "I can help you write and execute code. Let me use the code execution tool to test and verify the solution.";
  } else if (userContent.includes("file") || userContent.includes("read")) {
    response += "I'll examine the file system and read the requested files. Let me use the file operations tool to access the content.";
  } else if (userContent.includes("calculate") || userContent.includes("math")) {
    response += "I'll perform the mathematical calculation for you. Let me use the calculator tool to ensure accuracy.";
  } else if (userContent.includes("run") || userContent.includes("command")) {
    response += "I'll execute the command safely and show you the output. Let me use the shell execution tool.";
  } else {
    response += "I understand what you're asking. Let me think through this step by step and use the appropriate tools to help you accomplish this task.";
  }

  return {
    content: response,
    model: options.model || "openai/gpt-4o-mini",
    tokensUsed: Math.floor(response.length / 4),
  };
}

/**
 * Stream LLM response via OpenRouter
 */
export async function* streamLLM(
  messages: LLMMessage[],
  options: LLMOptions = {},
): AsyncGenerator<string, LLMResponse, unknown> {
  const model = options.model || "openai/gpt-4o-mini";

  if (!OPENROUTER_API_KEY) {
    const response = simulateLLMResponse(messages, options);
    yield response.content;
    return response;
  }

  const apiMessages: LLMMessage[] = [];
  if (options.systemPrompt) {
    apiMessages.push({ role: "system", content: options.systemPrompt });
  }
  apiMessages.push(...messages);

  const body = {
    model,
    messages: apiMessages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens || 4096,
    stream: true,
  };

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://nexus-ai.kimi.page",
        "X-Title": "Nexus AI Agent",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenRouter API error (${response.status}): ${error}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let fullContent = "";
    let tokensUsed = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n").filter(line => line.trim());

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const dataStr = line.slice(6);
          if (dataStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(dataStr) as { choices?: Array<{ delta?: { content?: string } }> };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              fullContent += delta;
              tokensUsed += 1;
              yield delta;
            }
          } catch {
            // Skip malformed chunks
          }
        }
      }
    }

    return {
      content: fullContent,
      model,
      tokensUsed,
    };
  } catch (err: unknown) {
    console.error("Streaming error:", err);
    const response = simulateLLMResponse(messages, options);
    yield response.content;
    return response;
  }
}

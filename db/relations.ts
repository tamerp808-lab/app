import { relations } from "drizzle-orm";
import {
  users, customModels, projects, conversations,
  messages, memoryNodes, agents, learningLog,
  toolCallsLog, liveActions,
} from "./schema";

export const usersRelations = relations(users, ({ many }) => ({
  conversations: many(conversations),
  agents: many(agents),
  projects: many(projects),
  memoryNodes: many(memoryNodes),
  learningLogs: many(learningLog),
  liveActions: many(liveActions),
  customModels: many(customModels),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, { fields: [projects.userId], references: [users.id] }),
  conversations: many(conversations),
  agents: many(agents),
  liveActions: many(liveActions),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  user: one(users, { fields: [conversations.userId], references: [users.id] }),
  project: one(projects, { fields: [conversations.projectId], references: [projects.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  toolCalls: many(toolCallsLog),
}));

export const agentsRelations = relations(agents, ({ one, many }) => ({
  user: one(users, { fields: [agents.userId], references: [users.id] }),
  project: one(projects, { fields: [agents.projectId], references: [projects.id] }),
  learningLogs: many(learningLog),
  liveActions: many(liveActions),
}));

export const memoryNodesRelations = relations(memoryNodes, ({ one }) => ({
  user: one(users, { fields: [memoryNodes.userId], references: [users.id] }),
  parent: one(memoryNodes, { fields: [memoryNodes.parentId], references: [memoryNodes.id] }),
}));

import { getDb } from "../api/queries/connection";

const db = getDb();
const tables = [
  "live_actions", "tool_calls_log", "learning_log", "agents",
  "memory_nodes", "messages", "conversations", "projects",
  "custom_models", "users",
];

async function seed() {
  // Drop all tables
  for (const t of tables) {
    try { await db.execute(`DROP TABLE IF EXISTS \`${t}\``); } catch { /* ignore */ }
  }

  // Users
  await db.execute(`
    CREATE TABLE users (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      unionId VARCHAR(255) NOT NULL UNIQUE,
      name VARCHAR(255),
      email VARCHAR(320),
      avatar TEXT,
      role ENUM('user','admin') NOT NULL DEFAULT 'user',
      settings JSON,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      updatedAt TIMESTAMP NOT NULL DEFAULT NOW() ON UPDATE NOW(),
      lastSignInAt TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);

  // Custom Models
  await db.execute(`
    CREATE TABLE custom_models (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      name VARCHAR(255) NOT NULL,
      provider VARCHAR(100) NOT NULL,
      apiUrl VARCHAR(500) NOT NULL,
      apiKey VARCHAR(500) NOT NULL,
      modelId VARCHAR(255) NOT NULL,
      isDefault ENUM('true','false') NOT NULL DEFAULT 'false',
      status ENUM('active','inactive') NOT NULL DEFAULT 'active',
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX cm_user_idx (userId)
    )
  `);

  // Projects
  await db.execute(`
    CREATE TABLE projects (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      type ENUM('software','webapp','game','cli','library','other') NOT NULL,
      status ENUM('planning','in_progress','paused','completed','archived') NOT NULL DEFAULT 'planning',
      path VARCHAR(500),
      gitRemote VARCHAR(500),
      gitProvider ENUM('github','gitlab','none') NOT NULL DEFAULT 'none',
      metadata JSON,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      updatedAt TIMESTAMP NOT NULL DEFAULT NOW() ON UPDATE NOW(),
      INDEX proj_user_idx (userId)
    )
  `);

  // Conversations
  await db.execute(`
    CREATE TABLE conversations (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      projectId INT UNSIGNED,
      title VARCHAR(255) NOT NULL,
      status ENUM('active','archived','deleted') NOT NULL DEFAULT 'active',
      model VARCHAR(255) DEFAULT 'openai/gpt-4o-mini',
      metadata JSON,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      updatedAt TIMESTAMP NOT NULL DEFAULT NOW() ON UPDATE NOW(),
      INDEX conv_user_idx (userId)
    )
  `);

  // Messages
  await db.execute(`
    CREATE TABLE messages (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      conversationId INT UNSIGNED NOT NULL,
      role ENUM('system','user','assistant','tool') NOT NULL,
      content LONGTEXT NOT NULL,
      toolCalls JSON,
      toolResults JSON,
      model VARCHAR(255),
      tokensUsed INT UNSIGNED,
      latencyMs INT UNSIGNED,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX msg_conv_idx (conversationId)
    )
  `);

  // Memory Nodes (Hierarchical)
  await db.execute(`
    CREATE TABLE memory_nodes (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      parentId INT UNSIGNED,
      level ENUM('episodic','semantic','procedural','conceptual') NOT NULL,
      \`key\` VARCHAR(255) NOT NULL,
      content LONGTEXT NOT NULL,
      embedding JSON,
      importance ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
      accessCount INT UNSIGNED NOT NULL DEFAULT 0,
      lastAccessed TIMESTAMP NOT NULL DEFAULT NOW(),
      metadata JSON,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX mem_user_idx (userId),
      INDEX mem_level_idx (level),
      INDEX mem_key_idx (\`key\`)
    )
  `);

  // Agents
  await db.execute(`
    CREATE TABLE agents (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      projectId INT UNSIGNED,
      name VARCHAR(255) NOT NULL,
      role ENUM('architect','developer','reviewer','tester','devops','researcher','custom') NOT NULL,
      description TEXT,
      systemPrompt LONGTEXT NOT NULL,
      model VARCHAR(255) DEFAULT 'openai/gpt-4o-mini',
      temperature VARCHAR(10) DEFAULT '0.7',
      tools JSON,
      capabilities JSON,
      status ENUM('active','idle','working','error','deleted') NOT NULL DEFAULT 'idle',
      usageCount INT UNSIGNED NOT NULL DEFAULT 0,
      successRate VARCHAR(10) DEFAULT '100',
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      updatedAt TIMESTAMP NOT NULL DEFAULT NOW() ON UPDATE NOW(),
      INDEX agent_user_idx (userId)
    )
  `);

  // Learning Log
  await db.execute(`
    CREATE TABLE learning_log (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      agentId INT UNSIGNED,
      type ENUM('insight','correction','optimization','pattern','error_fix') NOT NULL,
      \`trigger\` TEXT NOT NULL,
      learning LONGTEXT NOT NULL,
      applied ENUM('true','false') NOT NULL DEFAULT 'false',
      impact ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX learn_user_idx (userId)
    )
  `);

  // Tool Calls Log
  await db.execute(`
    CREATE TABLE tool_calls_log (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      messageId INT UNSIGNED NOT NULL,
      toolName VARCHAR(100) NOT NULL,
      toolInput JSON NOT NULL,
      toolOutput LONGTEXT,
      success ENUM('true','false') NOT NULL DEFAULT 'true',
      latencyMs INT UNSIGNED,
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX tool_msg_idx (messageId)
    )
  `);

  // Live Actions
  await db.execute(`
    CREATE TABLE live_actions (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      userId INT UNSIGNED NOT NULL,
      projectId INT UNSIGNED,
      agentId INT UNSIGNED,
      type ENUM('plan_draw','file_create','file_edit','file_delete','code_write','search_web','search_files','shell_exec','git_commit','git_push','test_run','build') NOT NULL,
      title VARCHAR(255) NOT NULL,
      description LONGTEXT,
      visualData JSON,
      status ENUM('pending','running','completed','failed','rolled_back') NOT NULL DEFAULT 'pending',
      createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
      INDEX la_user_idx (userId)
    )
  `);

  console.log("All tables created successfully!");
  process.exit(0);
}

seed().catch((e) => { console.error(e); process.exit(1); });

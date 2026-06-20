import { eq } from "drizzle-orm";
import * as schema from "@db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";

export async function findUserByUnionId(unionId: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.unionId, unionId))
    .limit(1);
  return rows.at(0);
}

export async function upsertUser(data: {
  unionId: string;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  role?: string;
  lastSignInAt?: Date;
}) {
  const values = {
    unionId: data.unionId,
    name: data.name,
    email: data.email,
    avatar: data.avatar,
    role: (data.role || "user") as "user" | "admin",
    lastSignInAt: data.lastSignInAt || new Date(),
  };

  const updateSet: Record<string, unknown> = {
    name: values.name,
    email: values.email,
    avatar: values.avatar,
    role: values.role,
    lastSignInAt: values.lastSignInAt,
    updatedAt: new Date(),
  };

  if (!data.role && data.unionId === env.ownerUnionId) {
    updateSet.role = "admin";
  }

  await getDb()
    .insert(schema.users)
    .values(values)
    .onDuplicateKeyUpdate({ set: updateSet });
}

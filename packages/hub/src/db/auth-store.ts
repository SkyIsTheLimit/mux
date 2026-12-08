import { join } from "node:path";
import { eq } from "drizzle-orm";
import { hubs } from "./schema/hub.ts";
import { connectDatabase } from "./local.server.ts";
import {
  authAccounts,
  authJwks,
  authSessions,
  authUsers,
  authVerifications,
} from "./schema/auth-schema.ts";

export const authSchema = {
  user: authUsers,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
  jwks: authJwks,
};

export async function openAuthStore(directory: string) {
  const db = await connectDatabase(join(directory, "hub.sqlite"));
  try {
    const row = await db
      .select({ secret: hubs.secret })
      .from(hubs)
      .where(eq(hubs.id, 1))
      .get();
    if (!row) throw new Error("Run mux install hub first.");
    return { db, secret: row.secret };
  } catch (error) {
    db.close();
    throw error;
  }
}

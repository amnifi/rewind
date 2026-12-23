import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  agent,
  agentHost,
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@/db/schema";

export type ConnectedApp = {
  id: string;
  name: string;
  uri: string | null;
  scopes: string[];
  connectedAt: string;
};

export type ConnectedAgent = {
  id: string;
  name: string;
  hostName: string | null;
  status: string;
  lastUsedAt: string | null;
  connectedAt: string;
};

/** MCP apps the user allowed, and agents acting for them (not revoked). */
export async function listConnections(userId: string) {
  const [apps, agents] = await Promise.all([
    db
      .select({
        id: oauthConsent.id,
        clientId: oauthConsent.clientId,
        name: oauthClient.name,
        uri: oauthClient.uri,
        scopes: oauthConsent.scopes,
        createdAt: oauthConsent.createdAt,
      })
      .from(oauthConsent)
      .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
      .where(eq(oauthConsent.userId, userId))
      .orderBy(desc(oauthConsent.createdAt)),
    db
      .select({
        id: agent.id,
        name: agent.name,
        hostName: agentHost.name,
        status: agent.status,
        lastUsedAt: agent.lastUsedAt,
        createdAt: agent.createdAt,
      })
      .from(agent)
      .innerJoin(agentHost, eq(agentHost.id, agent.hostId))
      .where(and(eq(agent.userId, userId), ne(agent.status, "revoked")))
      .orderBy(desc(agent.createdAt)),
  ]);
  return {
    apps: apps.map(
      (app): ConnectedApp => ({
        id: app.id,
        name: app.name ?? app.clientId,
        uri: app.uri,
        scopes: app.scopes,
        connectedAt: app.createdAt.toISOString(),
      }),
    ),
    agents: agents.map(
      (row): ConnectedAgent => ({
        id: row.id,
        name: row.name,
        hostName: row.hostName,
        status: row.status,
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        connectedAt: row.createdAt.toISOString(),
      }),
    ),
  };
}

/**
 * Disconnects an MCP app: drops the consent and the app's tokens for this
 * user, so it has to ask again. An access token already handed out stays
 * valid until it expires, as it's checked without the database.
 */
export async function disconnectApp(userId: string, consentId: string) {
  const [consent] = await db
    .select({ clientId: oauthConsent.clientId })
    .from(oauthConsent)
    .where(
      and(eq(oauthConsent.id, consentId), eq(oauthConsent.userId, userId)),
    );
  if (!consent) return { error: "That app isn't connected." };
  await db.transaction(async (tx) => {
    const scope = (table: typeof oauthRefreshToken | typeof oauthAccessToken) =>
      and(eq(table.userId, userId), eq(table.clientId, consent.clientId));
    await tx.delete(oauthRefreshToken).where(scope(oauthRefreshToken));
    await tx.delete(oauthAccessToken).where(scope(oauthAccessToken));
    await tx.delete(oauthConsent).where(eq(oauthConsent.id, consentId));
  });
  return { ok: true as const };
}

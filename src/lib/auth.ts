import { agentAuth } from "@better-auth/agent-auth";
import { apiKey } from "@better-auth/api-key";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import {
  admin,
  captcha,
  genericOAuth,
  jwt,
  organization,
} from "better-auth/plugins";
import { and, asc, eq, like, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { forgetAnalytics } from "@/lib/analytics-forget";
import { isGoogleEnabled, isSignupEnabled } from "@/lib/app-settings";
import { deleteOwnAvatar } from "@/lib/avatar-storage";
import { removeBackupSchedule } from "@/lib/backups";
import { clientIpOptions } from "@/lib/client-ip";
import { queueMail, sendMail } from "@/lib/email";
import { GENDERS } from "@/lib/gender";
import {
  blockedWhileImpersonating,
  IMPERSONATING,
  IMPERSONATING_MESSAGE,
} from "@/lib/impersonation";
import { mailName } from "@/lib/mail-name";
import { MCP_INSTRUCTIONS } from "@/lib/mcp-prompt";
import { NOTES_ACCOUNT_LINKING, notesOAuthConfig } from "@/lib/notes-oauth";
import { queuePush } from "@/lib/push";
import { overUsageLimit } from "@/lib/usage-limit";
import {
  ACCOUNT_UNVERIFIED,
  ACCOUNT_UNVERIFIED_MESSAGE,
  userIsVerified,
} from "@/lib/user-verification";
import {
  runWorkspaceTool,
  WORKSPACE_TOOLS,
  workspaceTool,
} from "@/lib/workspace-tools";

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Protected resource identifier MCP access tokens are bound to (`aud`). */
export const mcpResource = `${baseURL}/api/mcp`;

/** Prefix every personal API key carries, so a leaked key is recognisable. */
export const API_KEY_PREFIX = "rewind";

/** Scopes MCP clients may request beyond the OIDC identity scopes. */
export const mcpScopes = ["mcp:read", "mcp:write"] as const;

/** Page where people approve an agent's request, with `agent_id` and `code`. */
export const agentApprovalPage = "/device/capabilities";

/**
 * Agent Auth: agents (Claude Code, other MCP hosts with an Agent Auth
 * client) register with their own key and ask for capabilities, which are
 * the assistant's workspace tools. Every agent acts for a user who approved
 * it on `agentApprovalPage`; there are no autonomous, user-less agents.
 */
function agents() {
  return agentAuth({
    providerName: "Rewind",
    providerDescription: MCP_INSTRUCTIONS,
    modes: ["delegated"],
    approvalMethods: ["device_authorization"],
    deviceAuthorizationPage: agentApprovalPage,
    // Any agent may ask; nothing runs until the user approves it with the
    // code the agent shows them.
    allowDynamicHostRegistration: true,
    // Approving needs a signed-in session plus the agent's one-time code,
    // like the OAuth consent page; no second log-in.
    freshSessionWindow: 0,
    capabilities: WORKSPACE_TOOLS.map((info) => ({
      name: info.name,
      description: info.description,
      input: z.toJSONSchema(info.inputSchema, {
        io: "input",
        unrepresentable: "any",
      }) as Record<string, unknown>,
    })),
    validateCapabilities: (names) =>
      names.every((name) => workspaceTool(name) !== null),
    onExecute: ({ capability, arguments: input, agentSession }) =>
      runWorkspaceTool(agentSession.user.id, capability, input),
  });
}

/** Cloudflare Turnstile on log in and sign up, once a secret is set. */
function turnstile() {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  const plugin = captcha({
    provider: "cloudflare-turnstile",
    secretKey: secretKey ?? "",
    endpoints: ["/sign-in/email", "/sign-up/email"],
  });
  // Without a secret the check is skipped, so local setups need no keys. The
  // plugin stays in the list either way: a conditional entry would widen the
  // plugins tuple and lose the admin plugin's session types.
  return secretKey ? plugin : { ...plugin, onRequest: async () => {} };
}

/** Sign in with Google, once a client ID and secret are set. */
function socialProviders() {
  if (!isGoogleEnabled()) return {};
  return {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      // Google only hands out a refresh token on the first consent; asking
      // for consent every time keeps one on file even after re-linking.
      accessType: "offline",
      prompt: "select_account consent",
      // New accounts only when the sign-up page asks (`requestSignUp`), so
      // the sign-up switch below also covers Google.
      disableImplicitSignUp: true,
      disableIdTokenSignIn: true,
    },
  } as const;
}

const notesConfig = notesOAuthConfig(process.env);

export const auth = betterAuth({
  baseURL,
  // `pnpm dev:https` serves the same dev server over HTTPS.
  trustedOrigins:
    process.env.NODE_ENV === "development" ? ["https://localhost:3000"] : [],
  advanced: {
    // Set per install with CLIENT_IP_HEADER and TRUSTED_PROXIES. Locally no
    // header is sent and better-auth falls back to 127.0.0.1 (development
    // and test), so limits still apply.
    ipAddress: clientIpOptions(process.env),
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Only verified people use the app: sign-up sends a link and signs no
    // one in, and an admin can verify (or unverify) anyone from Admin.
    requireEmailVerification: true,
  },
  socialProviders: socialProviders(),
  account: {
    // Refresh tokens are long-lived; keep them unreadable in a DB dump.
    encryptOAuthTokens: true,
    accountLinking: {
      ...NOTES_ACCOUNT_LINKING,
      // A same-email Google sign-in joins the existing account only once
      // that account's email is verified (Better Auth's default). Anyone
      // else connects Google from Settings > Account, where a different
      // Google address is fine since they're already signed in. Google and
      // Notes are trusted providers: their same-email sign-in skips the
      // provider-side emailVerified check, but the local account must still
      // be verified (requireLocalEmailVerified, Better Auth's default). Notes
      // must only ever issue verified emails.
      allowDifferentEmails: true,
    },
  },
  // Rewind is opened in passing, sometimes weeks apart: a login form
  // instead of a blank page is the fastest way to stop opening it. Each day
  // of use pushes the expiry out again.
  session: {
    expiresIn: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
  },
  // Mail is fired without awaiting so response timing can't reveal whether
  // an address exists.
  emailVerification: {
    autoSignInAfterVerification: true,
    // A blocked log-in mails a fresh link, in case the first one expired.
    sendOnSignIn: true,
    sendVerificationEmail: async ({ user, url }) => {
      queueMail({
        to: user.email,
        subject: "Verify your email for Rewind",
        text: `Confirm this address for your Rewind account: ${url}`,
      });
    },
  },
  user: {
    additionalFields: {
      // The user's IANA zone; set by the server (`updateTimeZone`), never
      // by a sign-up or profile request.
      timeZone: { type: "string", required: false, input: false },
      // Optional and private (`src/lib/gender.ts`); null is "prefer not to
      // say". Better Auth doesn't check list types itself, so the validator
      // keeps out anything but the listed values.
      gender: {
        type: [...GENDERS],
        required: false,
        input: true,
        validator: { input: z.enum(GENDERS).nullable() },
      },
    },
    changeEmail: {
      enabled: true,
      // The current address approves first; then the new one is verified.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        queueMail({
          to: user.email,
          subject: "Approve your Rewind email change",
          text: `Someone asked to change your Rewind email to ${newEmail}. If that was you, approve it here: ${url}\n\nIf not, ignore this email and consider changing your password.`,
        });
      },
    },
    deleteUser: {
      enabled: true,
      afterDelete: async (user) => {
        await deleteOwnAvatar(user.image, user.id);
        // API keys hang off `referenceId` (a user or an organization), so
        // there's no foreign key to take them with the account.
        await db
          .delete(schema.apikey)
          .where(eq(schema.apikey.referenceId, user.id));
      },
    },
  },
  hooks: {
    // Admins can still add people from the admin page while sign-up is off.
    before: createAuthMiddleware(async (ctx) => {
      const signingUp =
        ctx.path === "/sign-up/email" ||
        (ctx.path === "/sign-in/social" && ctx.body?.requestSignUp === true);
      if (signingUp && !(await isSignupEnabled())) {
        throw new APIError("FORBIDDEN", {
          message: "Sign-up is turned off. Ask an admin for an account.",
        });
      }
      if (blockedWhileImpersonating(ctx.path)) {
        const current = await getSessionFromCtx(ctx);
        if (current?.session.impersonatedBy) {
          throw APIError.from("FORBIDDEN", {
            code: IMPERSONATING,
            message: IMPERSONATING_MESSAGE,
          });
        }
      }
    }),
    // A password an admin sets is often the answer to a stolen account, so
    // whoever is signed in with the old one has to go.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.context.returned instanceof APIError) return;
      if (ctx.path !== "/admin/set-user-password") return;
      const userId = ctx.body?.userId;
      if (typeof userId === "string" && userId) {
        await db
          .delete(schema.session)
          .where(eq(schema.session.userId, userId));
      }
    }),
  },
  // The JWT plugin's /token clashes with the OAuth provider's token endpoint.
  disabledPaths: ["/token"],
  databaseHooks: {
    user: {
      create: {
        // People an admin adds are trusted already.
        before: async (user, ctx) => {
          if (ctx?.path !== "/admin/create-user") return;
          return { data: { ...user, emailVerified: true } };
        },
      },
      delete: {
        // Covers self-service and admin deletion alike: an owned organization
        // would be left without an owner.
        before: async (user) => {
          const [owned] = await db
            .select({ id: schema.member.id })
            .from(schema.member)
            .where(
              and(
                eq(schema.member.userId, user.id),
                like(schema.member.role, "%owner%"),
              ),
            )
            .limit(1);
          if (owned) {
            throw new APIError("BAD_REQUEST", {
              message:
                "This user owns an organization. Delete it or hand it to another owner first.",
            });
          }
        },
        // Their backup settings go with the account; stop the schedule too.
        after: async (user) => {
          forgetAnalytics(user.id);
          await removeBackupSchedule(user.id).catch((error) =>
            console.warn("[backup] couldn't remove schedule", error),
          );
        },
      },
    },
    session: {
      create: {
        // Land new sessions in the user's oldest organization, if any.
        before: async (session, ctx) => {
          // Only verified people get a session, however they sign in
          // (password, Google, OAuth); admins may still impersonate.
          if (
            ctx?.path !== "/admin/impersonate-user" &&
            !(await userIsVerified(session.userId))
          ) {
            throw new APIError("FORBIDDEN", {
              code: ACCOUNT_UNVERIFIED,
              message: ACCOUNT_UNVERIFIED_MESSAGE,
            });
          }
          const [membership] = await db
            .select({ organizationId: schema.member.organizationId })
            .from(schema.member)
            .where(eq(schema.member.userId, session.userId))
            .orderBy(asc(schema.member.createdAt))
            .limit(1);
          return {
            data: {
              ...session,
              activeOrganizationId: membership?.organizationId ?? null,
            },
          };
        },
      },
    },
  },
  plugins: [
    organization({
      organizationHooks: {
        beforeCreateInvitation: async ({ inviter }) => {
          const over = await overUsageLimit(inviter.id, "invite");
          if (over) throw new APIError("TOO_MANY_REQUESTS", { message: over });
        },
      },
      async sendInvitationEmail({ id, email, inviter, organization }) {
        const from = mailName(inviter.user.name);
        const team = mailName(organization.name);
        const link = `${baseURL}/app/invitations?id=${encodeURIComponent(id)}`;
        await sendMail({
          to: email,
          subject: `Join ${team} on Rewind`,
          text: `${from} (${inviter.user.email}) invited you to join ${team} on Rewind.\n\nAccept the invitation: ${link}`,
        });
        // Someone who already has an account also hears about it on their devices.
        const [invitee] = await db
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(sql`lower(${schema.user.email}) = ${email.toLowerCase()}`)
          .limit(1);
        if (invitee) {
          queuePush(invitee.id, {
            title: `Join ${team}`,
            body: `${from} invited you to their team on Rewind.`,
            url: `/app/invitations?id=${encodeURIComponent(id)}`,
            tag: `invitation-${id}`,
          });
        }
      },
    }),
    turnstile(),
    admin(),
    jwt(),
    // Personal API keys: a long-lived token for scripts and MCP clients that
    // can't run the OAuth flow. Keys belong to one person, carry the access
    // level they were made with in `metadata` and are read by /api/mcp.
    apiKey({
      defaultPrefix: `${API_KEY_PREFIX}_`,
      enableMetadata: true,
      // A session is never mocked from a key: a key reaches the MCP tools
      // only, never the account endpoints (password, email, deletion).
      enableSessionForAPIKeys: false,
      // An agent chains many tool calls in a session; the default (10 a day)
      // would stop it mid-conversation.
      rateLimit: {
        enabled: true,
        timeWindow: 60 * 60 * 1000,
        maxRequests: 1000,
      },
    }),
    mcp({
      loginPage: "/login",
      consentPage: "/consent",
      resource: mcpResource,
      scopes: ["openid", "profile", "email", "offline_access", ...mcpScopes],
    }),
    cimd({
      fetchClientMetadataResource,
      metadataProfile: "mcp-2026-07-28",
    }),
    agents(),
    // "Continue with Notes"; not registered at all until Notes is configured.
    ...(notesConfig ? [genericOAuth({ config: [notesConfig] })] : []),
    // Must stay last so cookies set by the plugins above reach the response.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

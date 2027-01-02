import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";

const databaseURL = process.env.TEST_DATABASE_URL;

test("recover a retired login and protect the last usable method", {
  skip: !databaseURL,
}, async (t) => {
  process.env.DATABASE_URL = databaseURL;
  const { db } = await import("@/db");
  const {
    beforeUserCreate,
    loginMethods,
    passwordRecovery,
    protectLoginMethod,
    requireOpenSignup,
  } = await import("./login-methods");
  const { setSignupEnabled } = await import("./app-settings");
  const userId = crypto.randomUUID();
  const email = `${userId}@example.org`;
  const baseURL = "http://localhost:3000";
  const sent: string[] = [];
  const auth = betterAuth({
    baseURL,
    secret: crypto.randomUUID(),
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      ...passwordRecovery(baseURL, (mail) => sent.push(mail.text)),
    },
    databaseHooks: { account: { delete: { before: protectLoginMethod } } },
  });
  t.after(async () => {
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await db.$client.end();
  });
  await t.test(
    "closing signup during OAuth still allows admin creation",
    async (t) => {
      const [existing] = await db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.id, "default"));
      t.after(async () => {
        if (existing) await setSignupEnabled(existing.signupEnabled);
        else
          await db
            .delete(schema.appSettings)
            .where(eq(schema.appSettings.id, "default"));
      });
      const user = { emailVerified: false };
      await setSignupEnabled(true);
      await requireOpenSignup();
      await setSignupEnabled(false);
      await assert.rejects(
        beforeUserCreate(user, { path: "/callback/google" }),
        { status: "FORBIDDEN" },
      );
      await assert.rejects(beforeUserCreate(user, { path: "/sign-up/email" }), {
        status: "FORBIDDEN",
      });
      assert.deepEqual(
        await beforeUserCreate(user, { path: "/admin/create-user" }),
        { data: { emailVerified: true } },
      );
    },
  );
  await db
    .insert(schema.user)
    .values({ id: userId, name: "Test", email, emailVerified: true });
  const linked = (providerId: string) => ({
    id: crypto.randomUUID(),
    userId,
    providerId,
    accountId: crypto.randomUUID(),
  });
  await db.insert(schema.account).values(linked("notes"));
  const request = (email: string) =>
    auth.api.requestPasswordReset({ body: { email } });
  const unknown = await request(`absent-${email}`);
  assert.equal(sent.length, 0);
  assert.deepEqual(await request(email), unknown);
  const link = new URL(sent[0].split("\n\n")[1]);
  assert.equal(link.origin + link.pathname, `${baseURL}/reset-password`);
  const password = crypto.randomUUID();
  const reset = () =>
    auth.api.resetPassword({
      body: { token: link.hash.slice(1), newPassword: password },
    });
  await reset();
  await assert.rejects(reset(), { status: "BAD_REQUEST" });
  const signedIn = await auth.api.signInEmail({
    body: { email, password },
    returnHeaders: true,
  });
  assert.equal(signedIn.response.user.id, userId);
  const headers = new Headers({
    cookie: signedIn.headers.get("set-cookie")?.split(";")[0] ?? "",
  });
  const google = linked("google");
  await db.insert(schema.account).values(google);
  const unlink = (accountId: string) =>
    auth.api.unlinkAccount({ headers, body: { accountId } });
  const [credential] = await db
    .select()
    .from(schema.account)
    .where(
      and(
        eq(schema.account.userId, userId),
        eq(schema.account.providerId, "credential"),
      ),
    );
  await assert.rejects(unlink(credential.id), { status: "BAD_REQUEST" });
  await db
    .update(schema.account)
    .set({ password: null })
    .where(eq(schema.account.id, credential.id));
  await assert.rejects(unlink(google.id), { status: "BAD_REQUEST" });
  assert.deepEqual(await loginMethods(userId), {
    google: google.id,
    hasPassword: false,
  });
  await db
    .update(schema.account)
    .set({ password: credential.password })
    .where(eq(schema.account.id, credential.id));
  await unlink(google.id);
  assert.deepEqual(await loginMethods(userId), {
    google: null,
    hasPassword: true,
  });
  await request(email);
  await auth.api.resetPassword({
    body: {
      token: new URL(sent[1].split("\n\n")[1]).hash.slice(1),
      newPassword: crypto.randomUUID(),
    },
  });
  assert.equal(await auth.api.getSession({ headers }), null);
});

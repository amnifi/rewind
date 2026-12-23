import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { user } from "@/db/schema";
import { hasRole } from "@/lib/roles";

// Runs after every production migration, so unset ADMIN_* is a no-op rather
// than a failed deploy: drop ADMIN_PASSWORD once the account exists.
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME ?? "Admin";

  if (!email || !password) {
    console.log("ADMIN_EMAIL or ADMIN_PASSWORD not set, skipping admin seed");
    return;
  }

  const [existing] = await db
    .select({ id: user.id, role: user.role, verified: user.emailVerified })
    .from(user)
    .where(eq(user.email, email.toLowerCase()));

  // Never promote an existing account: with open sign-up, anyone could have
  // registered this address first.
  if (existing) {
    // Only verified people can sign in; keep the seeded admin among them.
    if (hasRole(existing.role, "admin") && !existing.verified) {
      await db
        .update(user)
        .set({ emailVerified: true })
        .where(eq(user.id, existing.id));
      console.log(`Verified admin user: ${email}`);
      return;
    }
    console.log(`Admin user already exists: ${email}`);
    return;
  }

  // Just enough Better Auth to create the user (hash, account row, role).
  // Not `@/lib/auth`: tsx runs this file as CommonJS after every production
  // migration, and Agent Auth, which that config loads, ships ESM only.
  const auth = betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true },
    plugins: [admin()],
  });
  await auth.api.createUser({
    body: {
      email,
      password,
      name,
      role: "admin",
      data: { emailVerified: true },
    },
  });

  console.log(`Admin user created: ${email}`);
}

seedAdmin()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

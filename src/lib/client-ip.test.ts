import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { betterAuth } from "better-auth";
import { clientIpOptions } from "@/lib/client-ip";

describe("clientIpOptions", () => {
  it("defaults to the header most proxies set", () => {
    assert.deepEqual(clientIpOptions({}), {
      ipAddressHeaders: ["x-forwarded-for"],
    });
  });

  it("takes the header and proxies the operator names", () => {
    assert.deepEqual(
      clientIpOptions({
        CLIENT_IP_HEADER: " X-Real-IP ",
        TRUSTED_PROXIES: "172.16.0.0/12, 10.0.0.1,fd00::/8",
      }),
      {
        ipAddressHeaders: ["x-real-ip"],
        trustedProxies: ["172.16.0.0/12", "10.0.0.1", "fd00::/8"],
      },
    );
  });

  it("refuses settings that would silently trust nothing", () => {
    assert.throws(
      () => clientIpOptions({ CLIENT_IP_HEADER: "x real ip" }),
      /CLIENT_IP_HEADER/,
    );
    for (const bad of ["traefik", "10.0.0.0/33", "10.0.0.0/", "1.2.3"]) {
      assert.throws(
        () => clientIpOptions({ TRUSTED_PROXIES: bad }),
        /TRUSTED_PROXIES/,
      );
    }
  });
});

/** Five password guesses, each sent with its own headers; the last status. */
async function guess(
  env: Record<string, string>,
  headers: (attempt: number) => Record<string, string>,
) {
  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-0000",
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: true, storage: "memory" },
    advanced: { ipAddress: clientIpOptions(env) },
    logger: { disabled: true },
  });
  let status = 0;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          ...headers(attempt),
        },
        body: JSON.stringify({ email: "a@example.com", password: "wrong-pw" }),
      }),
    );
    status = response.status;
  }
  return status;
}

describe("sign-in limits", () => {
  it("cannot be dodged with a header the install doesn't use", async () => {
    assert.equal(
      await guess({ CLIENT_IP_HEADER: "cf-connecting-ip" }, (n) => ({
        "cf-connecting-ip": "203.0.113.1",
        "x-forwarded-for": `198.51.100.${n}`,
      })),
      429,
    );
  });

  it("cannot be dodged by adding addresses in front of the proxy's", async () => {
    assert.equal(
      await guess(
        { CLIENT_IP_HEADER: "x-forwarded-for", TRUSTED_PROXIES: "10.0.0.0/8" },
        (n) => ({
          "x-forwarded-for": `198.51.100.${n}, 203.0.113.2, 10.0.0.1`,
        }),
      ),
      429,
    );
  });

  it("counts each caller on their own", async () => {
    assert.equal(
      await guess({ CLIENT_IP_HEADER: "cf-connecting-ip" }, (n) => ({
        "cf-connecting-ip": `203.0.113.${10 + n}`,
      })),
      401,
    );
  });
});

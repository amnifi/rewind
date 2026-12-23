import assert from "node:assert/strict";
import { test } from "node:test";
import { policyRedirect, readSiteSettings } from "@/lib/site-settings";

test("nothing is added unless the install sets it", () => {
  assert.deepEqual(readSiteSettings({ TERMS_URL: "", ANALYTICS_SITE: "x" }), {
    termsUrl: null,
    privacyUrl: null,
    analytics: null,
  });
});

test("reads links and analytics from the environment", () => {
  assert.deepEqual(
    readSiteSettings({
      TERMS_URL: " https://a.example/terms ",
      PRIVACY_URL: "https://a.example/privacy",
      ANALYTICS_SRC: "https://b.example/s.js",
      ANALYTICS_SITE: "me",
    }),
    {
      termsUrl: "https://a.example/terms",
      privacyUrl: "https://a.example/privacy",
      analytics: { src: "https://b.example/s.js", site: "me" },
    },
  );
});

test("only web addresses are used", () => {
  assert.deepEqual(
    readSiteSettings({
      TERMS_URL: "javascript:alert(1)",
      PRIVACY_URL: "/privacy",
      ANALYTICS_SRC: "data:text/javascript,1",
    }),
    { termsUrl: null, privacyUrl: null, analytics: null },
  );
});

test("/terms and /privacy go to the pages the install sets", () => {
  const set = readSiteSettings({ TERMS_URL: "https://a.example/terms" });
  assert.equal(policyRedirect("/terms", set), "https://a.example/terms");
  assert.equal(policyRedirect("/privacy", set), null);
  assert.equal(policyRedirect("/terms/more", set), null);
});

import { siteSettings } from "@/lib/site-settings";

/** This install's own terms and privacy pages, when it sets them. */
export async function PolicyLinks() {
  const { termsUrl, privacyUrl } = await siteSettings();
  if (!termsUrl && !privacyUrl) return null;
  const links = [
    { label: "Terms", href: termsUrl },
    { label: "Privacy", href: privacyUrl },
  ];
  return (
    <nav aria-label="Policies" className="ms-auto flex gap-3">
      {links.map(({ label, href }) =>
        href ? (
          <a
            key={label}
            href={href}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {label}
          </a>
        ) : null,
      )}
    </nav>
  );
}

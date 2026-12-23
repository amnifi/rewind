import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthError, AuthHeader } from "@/components/auth/auth-fields";
import { ConsentForm } from "@/components/auth/consent-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Authorize access" };

export default function ConsentPage({ searchParams }: PageProps<"/consent">) {
  return (
    <Suspense fallback={<ConsentSkeleton />}>
      <Consent searchParams={searchParams} />
    </Suspense>
  );
}

async function Consent({
  searchParams,
}: {
  searchParams: PageProps<"/consent">["searchParams"];
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of [value].flat()) {
      if (item !== undefined) query.append(key, item);
    }
  }

  // The provider signs the query it redirects with; reject anything edited.
  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return (
      <>
        <AuthHeader
          eyebrow="Connect an app"
          title="Link expired"
          description="Start the connection again from the app that sent you here."
        />
        <AuthError message="This authorization request is invalid or has expired." />
      </>
    );
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    redirect(`/login?${query.toString()}`);
  }

  const clientId = query.get("client_id") ?? "";
  const client = await auth.api
    .getOAuthClientPublic({
      query: { client_id: clientId },
      headers: requestHeaders,
    })
    .catch(() => null);

  return (
    <ConsentForm
      clientName={client?.client_name ?? clientId}
      clientUri={client?.client_uri ?? null}
      scopes={(query.get("scope") ?? "").split(" ").filter(Boolean)}
      user={{ name: session.user.name, email: session.user.email }}
    />
  );
}

function ConsentSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="size-12 rounded-2xl" />
      <Skeleton className="h-10 w-56 max-w-full" />
      <Skeleton className="h-4 w-64 max-w-full" />
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { AuthError } from "@/components/auth/auth-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { authClient } from "@/lib/auth-client";

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Creates an organization and makes it the active one. */
export function CreateOrgDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const finePointer = useFinePointer();
  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function reset() {
    setName("");
    setSlug("");
    setSlugEdited(false);
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!name.trim()) {
      setError("Enter a name for the organization.");
      nameRef.current?.focus();
      return;
    }
    if (!slugify(slug)) {
      setError("Enter a URL name: lowercase letters, numbers and dashes.");
      slugRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.organization.create({
      name: name.trim(),
      slug: slugify(slug),
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Could not create the organization");
      nameRef.current?.focus();
      return;
    }
    onOpenChange(false);
    reset();
    toast.success("Organization created");
    router.push("/app/settings/team");
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >
          <DialogHeader>
            <DialogTitle>New organization</DialogTitle>
            <DialogDescription>
              Share a workspace with your team. You'll be its owner.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4">
            <AuthError id={errorId} message={error} />
            <Field>
              <FieldLabel htmlFor="org-name">Name</FieldLabel>
              <Input
                id="org-name"
                ref={nameRef}
                name="organization-name"
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (!slugEdited) setSlug(slugify(event.target.value));
                }}
                placeholder="Acme Inc…"
                className="h-10 md:h-9"
                required
                autoFocus={finePointer}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="org-slug">URL name</FieldLabel>
              <Input
                id="org-slug"
                ref={slugRef}
                name="organization-slug"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={slug}
                onChange={(event) => {
                  setSlugEdited(true);
                  setSlug(event.target.value);
                }}
                placeholder="acme"
                className="h-10 md:h-9"
                pattern="[a-z0-9\-]+"
                required
              />
              <FieldDescription>
                Lowercase letters, numbers and dashes.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" className="h-10 md:h-9" disabled={pending}>
              {pending && <Spinner />}
              Create organization
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

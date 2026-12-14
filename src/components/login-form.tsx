"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Loader2Icon, LockIcon, MailIcon } from "lucide-react";
import { signIn } from "@/actions/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function validateEmail(value: string): string | null {
  if (value === "") return "Unesite email";
  if (!value.includes("@")) return "Unesite validan email";
  return null;
}

export function validatePassword(value: string): string | null {
  if (value === "") return "Unesite lozinku";
  if (value.length < 6) return "Lozinka mora imati najmanje 6 karaktera";
  return null;
}

/** The one sign-in form, for every project (FONIS look). */
export function LoginForm({ next = "/" }: { next?: string }) {
  const [isPending, startTransition] = useTransition();
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setError(null);
    if (nextEmailError || nextPasswordError) return;

    startTransition(async () => {
      // On success the action redirects; only failures come back.
      const result = await signIn(email, password, next);
      if (result && !result.ok) setError(result.error);
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-4 text-left">
      <Field id="email" label="Email" icon={<MailIcon />} error={emailError}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="ime.prezime@fonis.rs"
          className={fieldInputClass}
          aria-invalid={emailError ? true : undefined}
        />
      </Field>

      <Field id="password" label="Lozinka" icon={<LockIcon />} error={passwordError}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          className={fieldInputClass}
          aria-invalid={passwordError ? true : undefined}
        />
      </Field>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-center text-sm"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="mt-2 inline-flex h-12 w-full items-center justify-center rounded-full bg-fonis-accent px-6 text-base font-medium text-fonis-ink transition-colors hover:bg-fonis-accent-2 disabled:opacity-70"
      >
        {isPending ? <Loader2Icon className="size-5 animate-spin" /> : "Prijavi se"}
      </button>
    </form>
  );
}

const fieldInputClass =
  "h-12 rounded-full bg-white/5 pl-11 text-base md:text-base dark:bg-white/5";

function Field({
  id,
  label,
  icon,
  error,
  children,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  error: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="pl-4 text-sm font-light tracking-wider text-muted-foreground uppercase">
        {label}
      </Label>
      <div className="relative [&>svg]:pointer-events-none [&>svg]:absolute [&>svg]:top-1/2 [&>svg]:left-4 [&>svg]:size-4.5 [&>svg]:-translate-y-1/2 [&>svg]:text-muted-foreground">
        {icon}
        {children}
      </div>
      {error && <p className="pl-4 text-sm text-destructive">{error}</p>}
    </div>
  );
}

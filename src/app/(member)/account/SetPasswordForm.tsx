"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "@/lib/pwned-password";
import { PasswordRules } from "@/components/PasswordRules";

export function SetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(false);

    startTransition(async () => {
      // Supabase's password requirements, match, and the leaked-password check (src/lib/pwned-password.ts).
      const problem = await newPasswordProblem(password, confirmPassword);
      if (problem) {
        setError(problem);
        return;
      }

      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setSuccess(true);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="password"
          className="block text-xs font-medium text-blueprint-muted mb-2"
        >
          New password
        </label>
        <input
          id="password"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full bg-blueprint-raised border border-blueprint-line rounded-lg px-4 py-3 text-blueprint-ink focus:outline-none focus:border-blueprint-accent"
        />
        <PasswordRules password={password} />
      </div>
      <div>
        <label
          htmlFor="confirm_password"
          className="block text-xs font-medium text-blueprint-muted mb-2"
        >
          Confirm password
        </label>
        <input
          id="confirm_password"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          className="w-full bg-blueprint-raised border border-blueprint-line rounded-lg px-4 py-3 text-blueprint-ink focus:outline-none focus:border-blueprint-accent"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {success && <p className="text-sm text-blueprint-accent">Password set.</p>}
      <button
        type="submit"
        disabled={isPending}
        className="w-full bg-blueprint-accent text-black font-semibold text-sm py-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition"
      >
        {isPending ? "Saving…" : "Set password"}
      </button>
    </form>
  );
}

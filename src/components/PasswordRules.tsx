import { PASSWORD_RULES } from "@/lib/pwned-password";

/**
 * Live checklist under a "new password" field, so people see Supabase's
 * password requirements as they type (src/lib/pwned-password.ts).
 */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="mt-2 space-y-1 text-xs" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li key={rule.label} className={met ? "text-blueprint-accent" : "text-blueprint-muted"}>
            <span aria-hidden="true">{met ? "✓" : "○"}</span> {rule.label}
            <span className="sr-only">{met ? " (done)" : " (still needed)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

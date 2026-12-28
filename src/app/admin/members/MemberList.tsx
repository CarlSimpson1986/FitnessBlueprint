"use client";

import { useState, type ComponentProps } from "react";
import { memberMatches, type SearchableMember } from "@/lib/member-search";
import { AssignMembershipForm } from "./AssignMembershipForm";
import { DeletePersonButton } from "./DeletePersonButton";
import { ResetPasswordButton } from "./ResetPasswordButton";

export type MemberRow = SearchableMember & { id: string };

/** The members list with a search box. Filters in the browser: the page already loads everyone. */
export function MemberList({
  members,
  plans,
}: {
  members: MemberRow[];
  plans: ComponentProps<typeof AssignMembershipForm>["plans"];
}) {
  const [query, setQuery] = useState("");
  const shown = members.filter((m) => memberMatches(m, query));

  return (
    <>
      <p className="fb-eyebrow mb-3" aria-live="polite">
        Members ({query.trim() ? `${shown.length} of ${members.length}` : members.length})
      </p>

      {members.length === 0 ? (
        <p className="text-blueprint-muted text-sm">
          No members yet — they show up here once they buy a plan or you add them.
        </p>
      ) : (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email, phone or plan"
          aria-label="Search members"
          autoComplete="off"
          className="w-full mb-4 bg-blueprint-bg border border-blueprint-line rounded-lg text-base text-blueprint-ink placeholder:text-blueprint-muted px-3 py-2.5 focus:outline-none focus:border-blueprint-accent"
        />
      )}

      {members.length > 0 && shown.length === 0 && (
        <p className="text-blueprint-muted text-sm">No members match &ldquo;{query.trim()}&rdquo;.</p>
      )}

      <ul className="space-y-4">
        {shown.map((member) => (
          <li
            key={member.id}
            className="flex items-center justify-between gap-4 border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-4 py-4"
          >
            <div>
              <p className="text-blueprint-ink font-medium">{member.fullName}</p>
              <p className="text-xs text-blueprint-muted mt-1">{member.email}</p>
              <p className="text-xs text-blueprint-muted mt-1">{member.planLabel}</p>
            </div>
            <div className="flex items-center gap-2">
              <ResetPasswordButton memberId={member.id} />
              <AssignMembershipForm memberId={member.id} plans={plans} />
              <DeletePersonButton personId={member.id} name={member.fullName} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

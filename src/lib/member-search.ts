export type SearchableMember = {
  fullName: string;
  email: string | null;
  phone: string | null;
  planLabel: string;
};

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Digits only, without the leading 0 / +44 / 0044, so 07700 900123 finds +44 7700 900123. */
const phoneDigits = (s: string) => s.replace(/\D/g, "").replace(/^(?:0044|44|0)/, "");

/**
 * Members page search: every word typed must appear somewhere in the
 * name, email or plan, in any order; or it's (part of) their phone number.
 */
export function memberMatches(member: SearchableMember, query: string): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;

  const haystack = plain(`${member.fullName} ${member.email ?? ""} ${member.planLabel}`);
  if (words.every((w) => haystack.includes(w))) return true;

  if (!member.phone || !/^[\d\s+()-]+$/.test(query)) return false;
  const digits = phoneDigits(query);
  return digits.length >= 3 && phoneDigits(member.phone).includes(digits);
}

import Link from "next/link";

/** Weekly / Monthly tabs on the staff Check-ins page. */
export function CheckinViewSwitch({ active }: { active: "weekly" | "monthly" }) {
  const tab = (key: "weekly" | "monthly", label: string, href: string) => (
    <Link
      href={href}
      className={
        "flex-1 text-center text-xs font-medium rounded-lg py-2 border transition " +
        (active === key
          ? "bg-blueprint-accent text-black border-blueprint-accent"
          : "border-blueprint-line text-blueprint-ink hover:border-blueprint-accent")
      }
    >
      {label}
    </Link>
  );
  return (
    <div className="flex gap-2 mb-6">
      {tab("weekly", "Weekly", "/admin/check-ins")}
      {tab("monthly", "Monthly", "/admin/check-ins?view=monthly")}
    </div>
  );
}

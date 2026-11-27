import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackToMembersLink } from "@/components/back-to-members-link";
import { formatProvince, formatProvinceFull } from "@/lib/format";
import {
  formatGenderLabel,
  formatMemberName,
  getMemberAge,
  getPriorTermCount,
  isPartyMember,
  type AssemblyMemberProfile,
} from "@/lib/members";
import {
  getMemberById,
  getNeighborMembers,
  getUnitColleagues,
} from "@/lib/members-data";

export const dynamic = "force-dynamic";

type FieldSpec = {
  label: string;
  render: (member: AssemblyMemberProfile) => React.ReactNode;
};

type SectionSpec = {
  title: string;
  fields: FieldSpec[];
};

function textOrDash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function buildSections(): SectionSpec[] {
  return [
    {
      title: "Constituency & Election",
      fields: [
        {
          label: "Province / city",
          render: (m) =>
            m.province_name ? (
              <Link
                href={`/members?province=${encodeURIComponent(m.province_name)}`}
                className="font-medium text-brand hover:underline"
              >
                {formatProvinceFull(m.province_name)}
              </Link>
            ) : (
              "—"
            ),
        },
        {
          label: "Electoral unit",
          render: (m) =>
            m.electoral_unit_number && m.province_name ? (
              <Link
                href={`/members?province=${encodeURIComponent(m.province_name)}&unit=${m.electoral_unit_number}`}
                className="font-medium text-brand hover:underline"
              >
                Unit {m.electoral_unit_number}
              </Link>
            ) : (
              textOrDash(m.electoral_unit_number)
            ),
        },
        {
          label: "Constituency area",
          render: (m) => textOrDash(m.electoral_unit_description),
        },
      ],
    },
    {
      title: "Current Role & Political History",
      fields: [
        {
          label: "Occupation & position",
          render: (m) => textOrDash(m.occupation_position),
        },
        {
          label: "Workplace",
          render: (m) => textOrDash(m.workplace),
        },
        {
          label: "National Assembly history",
          render: (m) => textOrDash(m.national_assembly_history),
        },
        {
          label: "People's Council history",
          render: (m) => textOrDash(m.peoples_council_history),
        },
        {
          label: "Party joined on",
          render: (m) => textOrDash(m.party_joined_on),
        },
      ],
    },
    {
      title: "Personal Background",
      fields: [
        {
          label: "Full name (Vietnamese)",
          render: (m) => textOrDash(m.full_name),
        },
        {
          label: "Name without diacritics",
          render: (m) =>
            m.full_name_ascii ? formatMemberName(m.full_name_ascii) : "—",
        },
        {
          label: "Date of birth",
          render: (m) => {
            const age = getMemberAge(m.birth_year);
            if (!m.birth_date_text) return "—";
            return age ? `${m.birth_date_text} (age ${age} in 2026)` : m.birth_date_text;
          },
        },
        {
          label: "Gender",
          render: (m) => formatGenderLabel(m.gender),
        },
        {
          label: "Nationality",
          render: (m) => textOrDash(m.nationality),
        },
        {
          label: "Ethnicity",
          render: (m) => textOrDash(m.ethnicity),
        },
        {
          label: "Religion",
          render: (m) => textOrDash(m.religion),
        },
        {
          label: "Home town",
          render: (m) => textOrDash(m.home_town),
        },
        {
          label: "Residence",
          render: (m) => textOrDash(m.residence),
        },
      ],
    },
    {
      title: "Education, Qualifications & Source",
      fields: [
        {
          label: "General education",
          render: (m) => textOrDash(m.general_education),
        },
        {
          label: "Professional qualification",
          render: (m) => textOrDash(m.professional_qualification),
        },
        {
          label: "Academic title / degree",
          render: (m) => textOrDash(m.academic_title),
        },
        {
          label: "Political theory",
          render: (m) => textOrDash(m.political_theory),
        },
        {
          label: "Foreign language",
          render: (m) => textOrDash(m.foreign_language),
        },
        {
          label: "Notes",
          render: (m) => textOrDash(m.notes),
        },
        {
          label: "Official list reference",
          render: (m) =>
            m.source_page || m.source_row_number
              ? `Resolution 232/NQ-HĐBCQG · Page ${m.source_page ?? "—"}, Row #${m.source_row_number ?? "—"}`
              : "—",
        },
      ],
    },
  ];
}

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const member = await getMemberById(id).catch(() => null);
  if (!member) {
    return { title: "Member not found" };
  }

  const displayName = formatMemberName(member.full_name);
  const province = formatProvince(member.province_name);
  const title = province ? `${displayName} (${province})` : displayName;
  const summaryParts = [
    `${displayName}, deputy elected to the 16th National Assembly of Vietnam (2026–2031)`,
    province
      ? `representing ${formatProvinceFull(member.province_name)}${member.electoral_unit_number ? ` (Unit ${member.electoral_unit_number})` : ""}`
      : null,
    member.occupation_position ? member.occupation_position : null,
  ].filter(Boolean);
  const description = summaryParts.join(" — ").slice(0, 220);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
    },
  };
}

export default async function MemberPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const member = await getMemberById(id);

  if (!member) {
    notFound();
  }

  const [colleagues, neighbors] = await Promise.all([
    getUnitColleagues(
      member.province_name,
      member.electoral_unit_number,
      member.id,
    ),
    getNeighborMembers(member.source_row_number),
  ]);

  const displayName = formatMemberName(member.full_name);
  const age = getMemberAge(member.birth_year);
  const priorTerms = getPriorTermCount(member.national_assembly_history);
  const nonParty = !isPartyMember(member.party_joined_on);
  const sections = buildSections();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: displayName,
    alternateName: member.full_name_ascii
      ? formatMemberName(member.full_name_ascii)
      : undefined,
    jobTitle: member.occupation_position ?? undefined,
    worksFor: member.workplace
      ? { "@type": "Organization", name: member.workplace }
      : undefined,
    memberOf: {
      "@type": "Organization",
      name: "16th National Assembly of Vietnam",
    },
    nationality: member.nationality ?? "Vietnam",
    gender:
      member.gender === "Nam"
        ? "Male"
        : member.gender === "Nữ"
          ? "Female"
          : undefined,
    birthDate: member.birth_year ? String(member.birth_year) : undefined,
  };

  return (
    <main className="page-surface min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BackToMembersLink className="text-sm font-medium text-brand hover:underline" />

        <div className="mt-6 rounded-3xl border border-black/5 bg-emerald-950 p-6 text-emerald-50 shadow-sm sm:p-8 dark:border-emerald-800/60">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-200/80">
            Deputy · Term 16 · 2026–2031
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
            {displayName}
          </h1>
          <p className="mt-3 text-sm leading-6 text-emerald-100/90">
            {[
              formatProvinceFull(member.province_name),
              member.electoral_unit_number
                ? `Electoral Unit ${member.electoral_unit_number}`
                : null,
              member.occupation_position,
            ]
              .filter(Boolean)
              .join(" · ") || "Elected to the 16th National Assembly of Vietnam"}
          </p>

          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            {member.birth_year ? (
              <span className="rounded-full bg-emerald-900/90 px-3 py-1 text-emerald-100">
                Born {member.birth_year}
                {age ? ` (Age ${age})` : ""}
              </span>
            ) : null}
            {member.gender ? (
              <span className="rounded-full bg-emerald-900/90 px-3 py-1 text-emerald-100">
                {formatGenderLabel(member.gender)}
              </span>
            ) : null}
            <span className="rounded-full bg-emerald-900/90 px-3 py-1 text-emerald-100">
              {priorTerms > 0
                ? `${formatOrdinal(priorTerms + 1)} term (${member.national_assembly_history})`
                : "1st term (New deputy)"}
            </span>
            {nonParty ? (
              <span className="rounded-full bg-amber-400/20 px-3 py-1 font-medium text-amber-200">
                Non-party deputy
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-6">
          {sections.map((section) => (
            <section
              key={section.title}
              className="overflow-hidden rounded-3xl border border-border bg-card/85 shadow-sm"
            >
              <h2 className="border-b border-border bg-muted/40 px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground sm:px-6">
                {section.title}
              </h2>
              <dl className="divide-y divide-border">
                {section.fields.map((field) => (
                  <div
                    key={field.label}
                    className="grid gap-1 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] sm:gap-6 sm:px-6"
                  >
                    <dt className="text-sm font-medium text-muted-foreground">
                      {field.label}
                    </dt>
                    <dd className="text-sm leading-6">{field.render(member)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        {colleagues.length > 0 ? (
          <section className="mt-8 rounded-3xl border border-border bg-card/85 p-6 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">
                Other deputies elected in{" "}
                {formatProvince(member.province_name)} · Unit{" "}
                {member.electoral_unit_number}
              </h2>
              {member.province_name && member.electoral_unit_number ? (
                <Link
                  href={`/members?province=${encodeURIComponent(member.province_name)}&unit=${member.electoral_unit_number}`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  View all in unit →
                </Link>
              ) : null}
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {colleagues.map((colleague) => (
                <li key={colleague.id}>
                  <Link
                    href={`/members/${colleague.id}`}
                    className="block rounded-2xl border border-border bg-muted/30 p-4 transition hover:border-brand/50 hover:bg-muted/60"
                  >
                    <p className="font-medium text-brand">
                      {formatMemberName(colleague.full_name)}
                    </p>
                    {colleague.occupation_position ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {colleague.occupation_position}
                      </p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {neighbors.prev || neighbors.next ? (
          <nav
            aria-label="Adjacent deputies in official list"
            className="mt-8 grid gap-3 sm:grid-cols-2"
          >
            {neighbors.prev ? (
              <Link
                href={`/members/${neighbors.prev.id}`}
                className="rounded-2xl border border-border bg-card/85 p-4 text-sm transition hover:border-brand/50 hover:bg-muted/40"
              >
                <span className="block text-xs text-muted-foreground">
                  ← Previous in official list
                </span>
                <span className="mt-1 block font-medium text-brand">
                  {formatMemberName(neighbors.prev.full_name)}
                </span>
              </Link>
            ) : (
              <div />
            )}
            {neighbors.next ? (
              <Link
                href={`/members/${neighbors.next.id}`}
                className="rounded-2xl border border-border bg-card/85 p-4 text-right text-sm transition hover:border-brand/50 hover:bg-muted/40"
              >
                <span className="block text-xs text-muted-foreground">
                  Next in official list →
                </span>
                <span className="mt-1 block font-medium text-brand">
                  {formatMemberName(neighbors.next.full_name)}
                </span>
              </Link>
            ) : null}
          </nav>
        ) : null}

        <div className="mt-8 flex flex-wrap gap-3">
          <BackToMembersLink className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90">
            Back to members
          </BackToMembersLink>
          <Link
            href="/members/json"
            className="rounded-full border border-border bg-card/80 px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Open data (JSON / CSV)
          </Link>
        </div>
      </div>
    </main>
  );
}

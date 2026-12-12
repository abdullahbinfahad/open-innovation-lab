import { Badge } from "@/components/ui/badge";
import type { BibliographyItem } from "@shared/agent/researchCircle";
import type { StoredSource } from "@shared/agent/tools";

type SourceListProps = {
  sources: StoredSource[];
  bibliography?: BibliographyItem[];
};

function verificationBadge(
  source: StoredSource,
  bibliography: BibliographyItem[] | undefined
): { label: string; className: string } {
  const item = bibliography?.find(entry => entry.sourceId === source.id);
  if (item?.verification === "verified") {
    return {
      label: "verified",
      className: "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]",
    };
  }
  if (item?.verification === "mismatch") {
    return {
      label: "mismatch",
      className: "border-red-300 bg-red-50 text-red-700",
    };
  }
  if (!source.doi) {
    return {
      label: "no DOI",
      className: "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]",
    };
  }
  return {
    label: "unverified",
    className: "border-[#c8d6ca] bg-[#edf1ea] text-[#587166]",
  };
}

export function SourceList({ sources, bibliography }: SourceListProps) {
  return (
    <section
      aria-label="Collected sources"
      className="rounded-2xl border border-[#d9e2d6] bg-white p-4"
    >
      <h3 className="text-sm font-bold text-[#173029]">
        Sources ({sources.length})
      </h3>
      {sources.length === 0 ? (
        <p className="mt-2 text-sm leading-6 text-[#587166]">
          No sources collected yet. Sources appear here as the agent retrieves
          and saves them.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {sources.map(source => {
            const badge = verificationBadge(source, bibliography);
            return (
              <li
                key={source.id}
                className="rounded-xl border border-[#e2eadf] bg-[#fbfcf8] p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-sm font-semibold leading-5 text-[#244237]">
                    {source.title}
                  </p>
                  <Badge variant="outline" className={badge.className}>
                    {badge.label}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-5 text-[#6a8478]">
                  {source.authors.length > 0
                    ? source.authors.join(", ")
                    : "Authors not recorded"}
                  {source.year ? ` (${source.year})` : " (year unknown)"}
                  {source.venue ? `. ${source.venue}` : ""}
                </p>
                {source.doi ? (
                  <a
                    href={`https://doi.org/${source.doi}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block break-all text-xs font-semibold text-[#36564a] underline decoration-[#9cb4a2] underline-offset-2 hover:text-[#173029]"
                  >
                    DOI: {source.doi}
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-[#6a8478]">
                    No DOI recorded for this source.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

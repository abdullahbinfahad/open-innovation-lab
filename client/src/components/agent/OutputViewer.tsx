import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  researchCircleOutputSchema,
  type BibliographyItem,
} from "@shared/agent/researchCircle";
import type { AgentOutputDto } from "@shared/agent/runs";
import { Check, Eye, Loader2, X } from "lucide-react";
import { useState } from "react";

export type OutputReviewDecision = "approved" | "rejected" | "in_review";

type OutputViewerProps = {
  output: AgentOutputDto;
  reviewPending: boolean;
  showReviewerNote: boolean;
  onReview: (
    outputId: string,
    decision: OutputReviewDecision,
    note?: string
  ) => Promise<void>;
};

const VERIFICATION_LABELS: Record<BibliographyItem["verification"], string> = {
  verified: "verification: verified",
  unverified_no_doi: "verification: unverified (no DOI)",
  mismatch: "verification: mismatch",
};

function SectionTitle({ children }: { children: string }) {
  return (
    <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#6a8478]">
      {children}
    </h4>
  );
}

export function OutputViewer({
  output,
  reviewPending,
  showReviewerNote,
  onReview,
}: OutputViewerProps) {
  const [note, setNote] = useState("");
  const parsed = researchCircleOutputSchema.safeParse(output.content);
  const published = output.reviewStatus === "published";

  const cellCount = (theme: string, method: string): number => {
    if (!parsed.success) return 0;
    return (
      parsed.data.gapMap.cells.find(
        cell => cell.theme === theme && cell.method === method
      )?.count ?? 0
    );
  };

  return (
    <section
      aria-label="Agent output"
      className="rounded-2xl border border-[#d9e2d6] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-[#173029]">Output</h3>
        <Badge
          variant="outline"
          className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
        >
          Review status: {output.reviewStatus}
        </Badge>
        <Badge
          variant="outline"
          className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
        >
          Kind: {output.kind}
        </Badge>
      </div>
      <p className="mt-1 text-xs text-[#6a8478]">
        Created {new Date(output.createdAt).toLocaleString()}
        {output.reviewedAt
          ? `. Reviewed ${new Date(output.reviewedAt).toLocaleString()}.`
          : ". Not reviewed yet."}
      </p>

      {published && (
        <p className="mt-3 rounded-xl bg-[#edf1ea] p-3 text-sm leading-6 text-[#36564a]">
          This output is published and read-only. Review controls are disabled
          for published outputs.
        </p>
      )}

      {!parsed.success ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm leading-6 text-[#486459]">
            This output does not match the Research Circle output format, so it
            cannot be rendered as a structured report. The stored content is
            available in the details panel below.
          </p>
          <p className="text-sm leading-6 text-[#36564a]">
            {output.disclosureText}
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          <div>
            <SectionTitle>Research question</SectionTitle>
            <p className="mt-1.5 text-sm font-semibold leading-6 text-[#244237]">
              {parsed.data.question}
            </p>
            <p className="mt-1 text-xs text-[#6a8478]">
              Generated {parsed.data.generatedAt}
            </p>
          </div>

          <div>
            <SectionTitle>Coverage statement</SectionTitle>
            <p className="mt-1.5 text-sm leading-6 text-[#486459]">
              {parsed.data.coverageStatement}
            </p>
          </div>

          <div>
            <SectionTitle>Screening counts</SectionTitle>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ["Retrieved", parsed.data.screening.retrieved],
                  [
                    "Duplicates removed",
                    parsed.data.screening.duplicatesRemoved,
                  ],
                  ["Included", parsed.data.screening.included],
                  ["Excluded", parsed.data.screening.excluded],
                ] as const
              ).map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl bg-[#f4f6ef] p-3 text-center"
                >
                  <dd className="font-serif text-2xl text-[#173029]">
                    {value}
                  </dd>
                  <dt className="mt-0.5 text-xs font-semibold text-[#587166]">
                    {label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <SectionTitle>Search log</SectionTitle>
            <ul className="mt-2 space-y-1.5 text-sm leading-6 text-[#486459]">
              {parsed.data.searchLog.map((entry, index) => (
                <li key={`${entry.source}-${index}`}>
                  <span className="font-semibold text-[#244237]">
                    {entry.query}
                  </span>{" "}
                  on {entry.source}: {entry.resultCount} result
                  {entry.resultCount === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <SectionTitle>
              {`Annotated bibliography (${parsed.data.bibliography.length})`}
            </SectionTitle>
            {parsed.data.bibliography.length === 0 ? (
              <p className="mt-1.5 text-sm leading-6 text-[#587166]">
                No bibliography items in this output.
              </p>
            ) : (
              <ol className="mt-2 space-y-3">
                {parsed.data.bibliography.map(item => (
                  <li
                    key={item.sourceId}
                    className="rounded-xl border border-[#e2eadf] bg-[#fbfcf8] p-3"
                  >
                    <p className="text-sm font-semibold leading-6 text-[#244237]">
                      {item.citation}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge
                        variant="outline"
                        className={
                          item.verification === "verified"
                            ? "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]"
                            : item.verification === "mismatch"
                              ? "border-red-300 bg-red-50 text-red-700"
                              : "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]"
                        }
                      >
                        {VERIFICATION_LABELS[item.verification]}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
                      >
                        relevance: {item.relevance}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
                      >
                        {item.annotationBasis === "abstract"
                          ? "annotation based on abstract"
                          : "annotation based on metadata only"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#486459]">
                      {item.annotation}
                    </p>
                    {item.doi && (
                      <a
                        href={`https://doi.org/${item.doi}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block break-all text-xs font-semibold text-[#36564a] underline decoration-[#9cb4a2] underline-offset-2 hover:text-[#173029]"
                      >
                        DOI: {item.doi}
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <SectionTitle>Gap map</SectionTitle>
            {parsed.data.gapMap.themes.length === 0 ||
            parsed.data.gapMap.methods.length === 0 ? (
              <p className="mt-1.5 text-sm leading-6 text-[#587166]">
                No gap map themes or methods in this output.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
                  <caption className="pb-2 text-left text-xs leading-5 text-[#6a8478]">
                    Counts of retrieved records per theme and method. A zero
                    means not found in the retrieved set, not absent from the
                    literature.
                  </caption>
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="border border-[#d9e2d6] bg-[#f4f6ef] p-2 font-semibold text-[#244237]"
                      >
                        Theme
                      </th>
                      {parsed.data.gapMap.methods.map(method => (
                        <th
                          key={method}
                          scope="col"
                          className="border border-[#d9e2d6] bg-[#f4f6ef] p-2 font-semibold text-[#244237]"
                        >
                          {method}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.data.gapMap.themes.map(theme => (
                      <tr key={theme}>
                        <th
                          scope="row"
                          className="border border-[#d9e2d6] p-2 font-semibold text-[#36564a]"
                        >
                          {theme}
                        </th>
                        {parsed.data.gapMap.methods.map(method => (
                          <td
                            key={method}
                            className="border border-[#d9e2d6] p-2 text-[#486459]"
                          >
                            {cellCount(theme, method)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {parsed.data.gapMap.notFoundInRetrievedSet.length > 0 && (
              <div className="mt-3">
                <p className="text-sm font-semibold text-[#244237]">
                  Not found in retrieved set
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-[#486459]">
                  {parsed.data.gapMap.notFoundInRetrievedSet.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <SectionTitle>Next steps</SectionTitle>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-6 text-[#486459]">
              {parsed.data.nextSteps.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div>
            <SectionTitle>Limitations</SectionTitle>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-6 text-[#486459]">
              {parsed.data.limitations.map(limitation => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </div>

          <div>
            <SectionTitle>Disclosure</SectionTitle>
            <p className="mt-1.5 text-sm leading-6 text-[#36564a]">
              {parsed.data.disclosure}
            </p>
            {output.disclosureText !== parsed.data.disclosure && (
              <p className="mt-1 text-sm leading-6 text-[#36564a]">
                {output.disclosureText}
              </p>
            )}
          </div>
        </div>
      )}

      {!published && (
        <div className="mt-6 border-t border-[#e2eadf] pt-4">
          <h4 className="text-sm font-bold text-[#173029]">Review</h4>
          {showReviewerNote && (
            <p className="mt-1 text-xs leading-5 text-[#6a8478]">
              Review actions require a reviewer or admin account. If your
              account does not have that role, the server will refuse the action
              and show an error.
            </p>
          )}
          <div className="mt-3">
            <Label htmlFor={`output-review-note-${output.id}`}>
              Review note (optional)
            </Label>
            <Input
              id={`output-review-note-${output.id}`}
              value={note}
              onChange={event => setNote(event.target.value)}
              disabled={reviewPending}
              placeholder="Optional note recorded with the review decision"
              className="mt-1 border-[#c8d6ca] bg-white"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              className="rounded-full bg-[#173029] text-[#d9ff81] hover:bg-[#294b40]"
              disabled={reviewPending}
              onClick={() =>
                void onReview(output.id, "approved", note.trim() || undefined)
              }
            >
              {reviewPending ? (
                <Loader2
                  className="mr-2 size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Check className="mr-2 size-4" aria-hidden="true" />
              )}
              Approve output
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-red-300 bg-white font-semibold text-red-700 hover:bg-red-50 hover:text-red-800"
              disabled={reviewPending}
              onClick={() =>
                void onReview(output.id, "rejected", note.trim() || undefined)
              }
            >
              <X className="mr-2 size-4" aria-hidden="true" />
              Reject output
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-[#bed0c1] bg-white text-[#36564a]"
              disabled={reviewPending}
              onClick={() =>
                void onReview(output.id, "in_review", note.trim() || undefined)
              }
            >
              <Eye className="mr-2 size-4" aria-hidden="true" />
              Mark in review
            </Button>
          </div>
        </div>
      )}

      <details className="mt-5 rounded-xl bg-[#f4f6ef] p-3">
        <summary className="cursor-pointer text-xs font-bold text-[#36564a]">
          Raw JSON
        </summary>
        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-[#244237]">
          {JSON.stringify(output.content, null, 2)}
        </pre>
      </details>
    </section>
  );
}

import { useAuth } from "@/_core/hooks/useAuth";
import { ApprovalCard } from "@/components/agent/ApprovalCard";
import { CostMeter } from "@/components/agent/CostMeter";
import {
  OutputViewer,
  type OutputReviewDecision,
} from "@/components/agent/OutputViewer";
import { RunTimeline } from "@/components/agent/RunTimeline";
import { SourceList } from "@/components/agent/SourceList";
import { StopButton } from "@/components/agent/StopButton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { runEventSchema, type RunEvent } from "@shared/agent/events";
import { researchCircleOutputSchema } from "@shared/agent/researchCircle";
import {
  TERMINAL_RUN_STATUSES,
  type AgentMode,
  type AgentRunDetail,
  type AgentRunDto,
  type AgentSummary,
  type RunStatus,
} from "@shared/agent/runs";
import { Bot, Loader2, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

const RESEARCH_CIRCLE_KEY = "researchCircle";
const MOCK_BANNER =
  "MOCK MODE: no real model is used. Fixture data is labeled mock.";

function getGuestWorkspaceId(): string {
  const storageKey = "open-innovation-lab-guest-workspace";
  const existing = window.localStorage.getItem(storageKey);
  if (existing && /^[a-z0-9]{20,64}$/i.test(existing)) return existing;

  const generated = window.crypto?.randomUUID
    ? window.crypto.randomUUID().replaceAll("-", "")
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(storageKey, generated);
  return generated;
}

const STATUS_STYLES: Record<RunStatus, string> = {
  queued: "border-[#c8d6ca] bg-[#edf1ea] text-[#486459]",
  running: "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]",
  awaiting_approval: "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]",
  succeeded: "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]",
  failed: "border-red-300 bg-red-50 text-red-700",
  cancelled: "border-[#c8d6ca] bg-[#edf1ea] text-[#587166]",
  budget_exceeded: "border-red-300 bg-red-50 text-red-700",
  step_limit: "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]",
  timed_out: "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]",
};

const STATUS_EXPLANATIONS: Record<RunStatus, string> = {
  queued: "This run is queued and has not started yet.",
  running: "This run is running. Live updates appear in the timeline.",
  awaiting_approval:
    "This run is paused and awaiting your approval. Review the approval card below to continue or reject.",
  succeeded: "This run succeeded. The output is shown below if one was saved.",
  failed: "This run failed. The error details are shown below if recorded.",
  cancelled: "This run was cancelled before it finished.",
  budget_exceeded:
    "This run stopped because it exceeded its budget limit. See the budget usage below.",
  step_limit:
    "This run stopped because it reached the step limit. See the budget usage below.",
  timed_out: "This run stopped because it reached the time limit.",
};

function parseCommaList(value: string): string[] {
  return value
    .split(",")
    .map(item => item.trim())
    .filter(item => item.length > 0);
}

export default function AgentConsole() {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const utils = trpc.useUtils();
  const [guestId] = useState(getGuestWorkspaceId);
  const identity = useMemo(
    () => (isAuthenticated ? {} : { guestId }),
    [guestId, isAuthenticated]
  );

  const [selectedAgentKey, setSelectedAgentKey] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [liveEvents, setLiveEvents] = useState<RunEvent[]>([]);
  const [offline, setOffline] = useState(false);
  const seenEventsRef = useRef<{ runId: string | null; seen: Set<string> }>({
    runId: null,
    seen: new Set(),
  });

  // Start form state (Research Circle input schema fields).
  const [question, setQuestion] = useState("");
  const [questionTouched, setQuestionTouched] = useState(false);
  const [scopeNotes, setScopeNotes] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [maxSources, setMaxSources] = useState("20");
  const [inclusion, setInclusion] = useState("");
  const [exclusion, setExclusion] = useState("");
  const [modeChoice, setModeChoice] = useState<AgentMode | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const agentsQuery = trpc.agent.agents.useQuery({}, { enabled: !loading });
  const agents = (agentsQuery.data?.agents ?? []) as AgentSummary[];
  const modeDefault = (agentsQuery.data?.modeDefault ?? "mock") as AgentMode;
  const agentsEnabled = agentsQuery.data?.enabled ?? false;
  const effectiveMode: AgentMode = modeChoice ?? modeDefault;
  const effectiveAgentKey =
    selectedAgentKey ??
    agents.find(agent => agent.key === RESEARCH_CIRCLE_KEY)?.key ??
    agents[0]?.key ??
    RESEARCH_CIRCLE_KEY;

  const listQuery = trpc.agent.list.useQuery(
    { ...identity, limit: 20 },
    { enabled: !loading }
  );
  const runs = (listQuery.data?.runs ?? []) as AgentRunDto[];

  const detailQuery = trpc.agent.get.useQuery(
    { ...identity, runId: selectedRunId ?? "" },
    { enabled: !loading && Boolean(selectedRunId) }
  );
  const detail = detailQuery.data as AgentRunDetail | undefined;
  const selectedListRun = runs.find(run => run.id === selectedRunId);
  const runStatus: RunStatus | undefined =
    detail?.run.status ?? selectedListRun?.status;
  const runMode: AgentMode | undefined =
    detail?.run.mode ?? selectedListRun?.mode;
  const isTerminal = runStatus
    ? TERMINAL_RUN_STATUSES.includes(runStatus)
    : false;
  const isActive = Boolean(runStatus) && !isTerminal;

  const invalidateRunData = async (runId?: string) => {
    await Promise.all([
      utils.agent.list.invalidate({ ...identity, limit: 20 }),
      runId
        ? utils.agent.get.invalidate({ ...identity, runId })
        : Promise.resolve(),
    ]);
  };

  const startMutation = trpc.agent.start.useMutation({
    onSuccess: async (result: { runId: string }) => {
      setSelectedRunId(result.runId);
      await invalidateRunData(result.runId);
      toast.success("Run started.");
    },
    onError: error => toast.error(error.message),
  });

  const cancelMutation = trpc.agent.cancel.useMutation({
    onSuccess: async () => {
      await invalidateRunData(selectedRunId ?? undefined);
      toast.success("Stop requested for this run.");
    },
    onError: error => toast.error(error.message),
  });

  const approveMutation = trpc.agent.approve.useMutation({
    onSuccess: async () => {
      await invalidateRunData(selectedRunId ?? undefined);
      toast.success("Approval recorded.");
    },
    onError: error => toast.error(error.message),
  });

  const rejectMutation = trpc.agent.reject.useMutation({
    onSuccess: async () => {
      await invalidateRunData(selectedRunId ?? undefined);
      toast.success("Rejection recorded.");
    },
    onError: error => toast.error(error.message),
  });

  const reviewMutation = trpc.agent.output.review.useMutation({
    onSuccess: async () => {
      await invalidateRunData(selectedRunId ?? undefined);
      toast.success("Review decision recorded.");
    },
    onError: error => toast.error(error.message),
  });

  // Reset live state when the selected run changes.
  useEffect(() => {
    setLiveEvents([]);
    setOffline(false);
    seenEventsRef.current = { runId: selectedRunId, seen: new Set() };
  }, [selectedRunId]);

  // Polling fallback while the run is active.
  const refetchDetailRef = useRef(detailQuery.refetch);
  refetchDetailRef.current = detailQuery.refetch;
  const refetchListRef = useRef(listQuery.refetch);
  refetchListRef.current = listQuery.refetch;
  useEffect(() => {
    if (!selectedRunId || !isActive) return;
    const timer = window.setInterval(() => {
      void refetchDetailRef.current();
      void refetchListRef.current();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [selectedRunId, isActive]);

  // Live event stream (SSE) for the selected non-terminal run.
  useEffect(() => {
    if (!selectedRunId || isTerminal) return;
    const params = isAuthenticated
      ? ""
      : `?guestId=${encodeURIComponent(guestId)}`;
    const source = new EventSource(
      `/api/agent/runs/${encodeURIComponent(selectedRunId)}/events${params}`
    );

    source.onopen = () => setOffline(false);
    source.onerror = () => setOffline(true);
    source.onmessage = message => {
      const raw = String(message.data);
      const seen = seenEventsRef.current;
      if (seen.runId === selectedRunId) {
        if (seen.seen.has(raw)) return;
        seen.seen.add(raw);
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw);
      } catch {
        return;
      }
      const parsed = runEventSchema.safeParse(parsedJson);
      if (!parsed.success) return;
      setOffline(false);
      setLiveEvents(previous => [...previous, parsed.data]);
      if (
        parsed.data.type === "run.finished" ||
        parsed.data.type === "run.error"
      ) {
        source.close();
        void refetchDetailRef.current();
        void refetchListRef.current();
      }
    };

    return () => source.close();
  }, [selectedRunId, isTerminal, isAuthenticated, guestId]);

  const questionLength = question.trim().length;
  const questionError =
    questionLength < 20
      ? "Question must be at least 20 characters."
      : questionLength > 500
        ? "Question must be at most 500 characters."
        : null;

  function handleStart(event: React.FormEvent) {
    event.preventDefault();
    setQuestionTouched(true);
    setFormError(null);

    if (questionError) {
      setFormError(questionError);
      return;
    }
    if (scopeNotes.length > 1000) {
      setFormError("Scope notes must be at most 1000 characters.");
      return;
    }
    const parsedMaxSources = Number(maxSources);
    if (
      !Number.isInteger(parsedMaxSources) ||
      parsedMaxSources < 5 ||
      parsedMaxSources > 40
    ) {
      setFormError("Max sources must be a whole number between 5 and 40.");
      return;
    }
    const parsedYearFrom = yearFrom.trim() ? Number(yearFrom) : undefined;
    const parsedYearTo = yearTo.trim() ? Number(yearTo) : undefined;
    for (const [label, year] of [
      ["Year from", parsedYearFrom],
      ["Year to", parsedYearTo],
    ] as const) {
      if (
        year !== undefined &&
        (!Number.isInteger(year) || year < 1900 || year > 2100)
      ) {
        setFormError(`${label} must be a year between 1900 and 2100.`);
        return;
      }
    }
    if (
      parsedYearFrom !== undefined &&
      parsedYearTo !== undefined &&
      parsedYearFrom > parsedYearTo
    ) {
      setFormError("Year from must not be after year to.");
      return;
    }
    const inclusionList = parseCommaList(inclusion);
    const exclusionList = parseCommaList(exclusion);
    if (inclusionList.length > 8 || exclusionList.length > 8) {
      setFormError(
        "Inclusion and exclusion each allow at most 8 comma separated items."
      );
      return;
    }
    if ([...inclusionList, ...exclusionList].some(item => item.length > 200)) {
      setFormError(
        "Each inclusion or exclusion item must be at most 200 characters."
      );
      return;
    }

    startMutation.mutate({
      ...identity,
      agentKey: effectiveAgentKey,
      mode: effectiveMode,
      input: {
        question: question.trim(),
        scopeNotes: scopeNotes.trim() || undefined,
        yearFrom: parsedYearFrom,
        yearTo: parsedYearTo,
        maxSources: parsedMaxSources,
        inclusion: inclusionList,
        exclusion: exclusionList,
        language: "en",
      },
    });
  }

  const sortedApprovals = useMemo(() => {
    if (!detail) return [];
    return [...detail.approvals].sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (b.status === "pending" && a.status !== "pending") return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [detail]);

  const bibliography = useMemo(() => {
    if (!detail) return undefined;
    for (const output of detail.outputs) {
      const parsed = researchCircleOutputSchema.safeParse(output.content);
      if (parsed.success) return parsed.data.bibliography;
    }
    return undefined;
  }, [detail]);

  const showMockBanner = effectiveMode === "mock" || runMode === "mock";
  const isAdmin = user?.role === "admin";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6ef] text-[#173029]">
        <Loader2 className="mr-3 size-5 animate-spin" aria-hidden="true" />
        Loading agent console
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f6ef] text-[#173029]">
      <header className="sticky top-0 z-30 border-b border-[#d9e2d6]/80 bg-[#f4f6ef]/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-full bg-[#173029] font-serif text-lg text-[#d9ff81]">
              O
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Open Innovation Lab
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[#587166] sm:block">
              {user?.name ?? "Guest workspace, this device"}
            </span>
            {isAuthenticated && (
              <Button
                variant="outline"
                className="rounded-full border-[#bed0c1] bg-transparent"
                onClick={() => void logout()}
              >
                Sign out
              </Button>
            )}
            <Button
              variant="outline"
              className="rounded-full border-[#bed0c1] bg-transparent"
              asChild
            >
              <Link href="/assistant">Assistant</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-12 lg:py-9">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6a8478]">
          Agents
        </p>
        <h1 className="mt-1 font-serif text-4xl tracking-[-0.04em]">
          Agent Console
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#587166]">
          Start an agent run, watch it work step by step, approve or reject
          gated actions, and review the output before anything is published.
        </p>

        {showMockBanner && (
          <Alert className="mt-5 border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]">
            <AlertTitle>{MOCK_BANNER}</AlertTitle>
          </Alert>
        )}
        {agentsQuery.data && !agentsEnabled && (
          <Alert className="mt-5 border-red-300 bg-red-50 text-red-700">
            <AlertTitle>Agents are currently disabled</AlertTitle>
            <AlertDescription className="text-red-700">
              Starting new runs is turned off. Existing runs below can still be
              viewed.
            </AlertDescription>
          </Alert>
        )}

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-5">
            <section
              aria-label="Available agents"
              className="rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-5"
            >
              <h2 className="font-serif text-2xl tracking-[-0.03em]">Agents</h2>
              {agentsQuery.isLoading ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-[#6a8478]">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading agents
                </p>
              ) : agentsQuery.isError ? (
                <div className="mt-3 space-y-3">
                  <p className="text-sm leading-6 text-red-700">
                    Could not load the agent list.{" "}
                    {agentsQuery.error?.message ?? "Unknown error."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full border-[#bed0c1] bg-transparent"
                    onClick={() => void agentsQuery.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : agents.length === 0 ? (
                <p className="mt-3 text-sm leading-6 text-[#587166]">
                  No agents are available yet.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {agents.map((agent: AgentSummary) => {
                    const selected = agent.key === effectiveAgentKey;
                    return (
                      <li
                        key={agent.key}
                        className={`rounded-2xl border p-4 ${
                          selected
                            ? "border-[#173029] bg-white"
                            : "border-[#d9e2d6] bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Bot
                            className="size-4 text-[#36564a]"
                            aria-hidden="true"
                          />
                          <h3 className="text-sm font-bold text-[#173029]">
                            {agent.name}
                          </h3>
                          <Badge
                            variant="outline"
                            className={
                              agent.status === "In progress"
                                ? "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]"
                                : "border-[#c8d6ca] bg-[#edf1ea] text-[#587166]"
                            }
                          >
                            Status: {agent.status}
                          </Badge>
                          {selected && (
                            <Badge
                              variant="outline"
                              className="border-[#173029] bg-[#d9ff81] text-[#173029]"
                            >
                              Selected
                            </Badge>
                          )}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-[#486459]">
                          {agent.description}
                        </p>
                        {agent.allowedTools.length > 0 && (
                          <p className="mt-2 text-xs leading-5 text-[#6a8478]">
                            Allowed tools: {agent.allowedTools.join(", ")}
                          </p>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-pressed={selected}
                          disabled={selected}
                          onClick={() => setSelectedAgentKey(agent.key)}
                          className="mt-3 rounded-full border-[#bed0c1] bg-transparent text-[#36564a]"
                        >
                          {selected ? "Selected agent" : `Select ${agent.name}`}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {effectiveAgentKey === RESEARCH_CIRCLE_KEY ? (
                <form
                  onSubmit={handleStart}
                  className="mt-6 space-y-4"
                  noValidate
                >
                  <h3 className="text-sm font-bold text-[#173029]">
                    Start a Research Circle run
                  </h3>
                  <div>
                    <Label htmlFor="agent-question">Research question</Label>
                    <Textarea
                      id="agent-question"
                      value={question}
                      onChange={event => setQuestion(event.target.value)}
                      onBlur={() => setQuestionTouched(true)}
                      aria-invalid={Boolean(questionTouched && questionError)}
                      aria-describedby="agent-question-help"
                      placeholder="What should the research circle investigate?"
                      className="mt-1 min-h-24 border-[#c8d6ca] bg-white"
                    />
                    <p
                      id="agent-question-help"
                      className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-[#6a8478]"
                    >
                      <span>Required, 20 to 500 characters.</span>
                      <span>{questionLength} / 500</span>
                    </p>
                    {questionTouched && questionError && (
                      <p
                        role="alert"
                        className="mt-1 text-xs font-semibold text-red-700"
                      >
                        {questionError}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="agent-scope">Scope notes (optional)</Label>
                    <Textarea
                      id="agent-scope"
                      value={scopeNotes}
                      onChange={event => setScopeNotes(event.target.value)}
                      placeholder="Boundaries, context, or what to focus on"
                      className="mt-1 min-h-16 border-[#c8d6ca] bg-white"
                    />
                    <p className="mt-1 text-right text-xs text-[#6a8478]">
                      {scopeNotes.length} / 1000
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div>
                      <Label htmlFor="agent-year-from">Year from</Label>
                      <Input
                        id="agent-year-from"
                        type="number"
                        inputMode="numeric"
                        min={1900}
                        max={2100}
                        value={yearFrom}
                        onChange={event => setYearFrom(event.target.value)}
                        placeholder="Any"
                        className="mt-1 border-[#c8d6ca] bg-white"
                      />
                    </div>
                    <div>
                      <Label htmlFor="agent-year-to">Year to</Label>
                      <Input
                        id="agent-year-to"
                        type="number"
                        inputMode="numeric"
                        min={1900}
                        max={2100}
                        value={yearTo}
                        onChange={event => setYearTo(event.target.value)}
                        placeholder="Any"
                        className="mt-1 border-[#c8d6ca] bg-white"
                      />
                    </div>
                    <div>
                      <Label htmlFor="agent-max-sources">Max sources</Label>
                      <Input
                        id="agent-max-sources"
                        type="number"
                        inputMode="numeric"
                        min={5}
                        max={40}
                        value={maxSources}
                        onChange={event => setMaxSources(event.target.value)}
                        className="mt-1 border-[#c8d6ca] bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="agent-inclusion">
                      Inclusion criteria (comma separated, optional)
                    </Label>
                    <Input
                      id="agent-inclusion"
                      value={inclusion}
                      onChange={event => setInclusion(event.target.value)}
                      placeholder="empirical studies only, peer reviewed"
                      className="mt-1 border-[#c8d6ca] bg-white"
                    />
                  </div>
                  <div>
                    <Label htmlFor="agent-exclusion">
                      Exclusion criteria (comma separated, optional)
                    </Label>
                    <Input
                      id="agent-exclusion"
                      value={exclusion}
                      onChange={event => setExclusion(event.target.value)}
                      placeholder="editorials, preprints"
                      className="mt-1 border-[#c8d6ca] bg-white"
                    />
                  </div>

                  <div>
                    <Label htmlFor="agent-mode">Mode</Label>
                    <select
                      id="agent-mode"
                      value={effectiveMode}
                      onChange={event =>
                        setModeChoice(event.target.value as AgentMode)
                      }
                      className="mt-1 h-9 w-full rounded-md border border-[#c8d6ca] bg-white px-3 text-sm text-[#173029] focus:outline-none focus:ring-2 focus:ring-[#36564a]/40"
                    >
                      <option value="mock">
                        Mock (fixture data, no real model)
                      </option>
                      <option value="live">
                        Live (real model and sources)
                      </option>
                    </select>
                    <p className="mt-1 text-xs text-[#6a8478]">
                      Default mode for this deployment: {modeDefault}.
                    </p>
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="text-sm font-semibold text-red-700"
                    >
                      {formError}
                    </p>
                  )}

                  <Button
                    type="submit"
                    disabled={
                      startMutation.isPending ||
                      !agentsEnabled ||
                      agentsQuery.isLoading
                    }
                    className="h-11 w-full rounded-full bg-[#173029] text-[#d9ff81] hover:bg-[#294b40]"
                  >
                    {startMutation.isPending ? (
                      <Loader2
                        className="mr-2 size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Play className="mr-2 size-4" aria-hidden="true" />
                    )}
                    {startMutation.isPending ? "Starting run..." : "Start run"}
                  </Button>
                  {!agentsEnabled && !agentsQuery.isLoading && (
                    <p className="text-xs leading-5 text-[#6a8478]">
                      Starting runs is disabled right now, so the start button
                      is unavailable.
                    </p>
                  )}
                </form>
              ) : (
                <p className="mt-6 rounded-2xl bg-[#edf1ea] p-4 text-sm leading-6 text-[#587166]">
                  A start form is not available for this agent yet. Select the
                  Research Circle Agent to start a run.
                </p>
              )}
            </section>

            <section
              aria-label="Run history"
              className="rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-5"
            >
              <h2 className="font-serif text-2xl tracking-[-0.03em]">
                Run history
              </h2>
              {listQuery.isLoading ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-[#6a8478]">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading runs
                </p>
              ) : listQuery.isError ? (
                <div className="mt-3 space-y-3">
                  <p className="text-sm leading-6 text-red-700">
                    Could not load run history.{" "}
                    {listQuery.error?.message ?? "Unknown error."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full border-[#bed0c1] bg-transparent"
                    onClick={() => void listQuery.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : runs.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-[#edf1ea] p-4 text-sm leading-6 text-[#587166]">
                  No runs yet. Start your first run with the form above and it
                  will appear here.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {runs.map((run: AgentRunDto) => {
                    const selected = run.id === selectedRunId;
                    return (
                      <li key={run.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedRunId(run.id)}
                          className={`w-full rounded-2xl border p-3 text-left transition ${
                            selected
                              ? "border-[#173029] bg-[#d9ff81]/40"
                              : "border-[#d9e2d6] bg-white hover:bg-[#edf1ea]"
                          }`}
                        >
                          <span className="line-clamp-2 text-sm font-semibold leading-5 text-[#244237]">
                            {run.goal || "(no goal recorded)"}
                          </span>
                          <span className="mt-2 flex flex-wrap gap-1.5">
                            <Badge
                              variant="outline"
                              className={STATUS_STYLES[run.status]}
                            >
                              Status: {run.status}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
                            >
                              Mode: {run.mode}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
                            >
                              Agent: {run.agentKey}
                            </Badge>
                          </span>
                          <span className="mt-1.5 block text-xs text-[#6a8478]">
                            Started {new Date(run.startedAt).toLocaleString()}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="min-w-0 space-y-5">
            {!selectedRunId ? (
              <section className="rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-6">
                <h2 className="font-serif text-2xl tracking-[-0.03em]">
                  No run selected
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#587166]">
                  Start a run or pick one from the run history. The timeline,
                  approvals, budget, sources, and output will appear here.
                </p>
              </section>
            ) : detailQuery.isLoading && !detail ? (
              <section className="flex items-center gap-2 rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-6 text-sm text-[#6a8478]">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Loading run
              </section>
            ) : detailQuery.isError && !detail ? (
              <section className="rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-6">
                <h2 className="font-serif text-2xl tracking-[-0.03em]">
                  Could not load this run
                </h2>
                <p className="mt-2 text-sm leading-6 text-red-700">
                  {detailQuery.error?.message ?? "Unknown error."}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 rounded-full border-[#bed0c1] bg-transparent"
                  onClick={() => void detailQuery.refetch()}
                >
                  Retry
                </Button>
              </section>
            ) : detail ? (
              <>
                <section
                  aria-label="Selected run"
                  className="rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6a8478]">
                        {detail.run.agentKey}
                      </p>
                      <h2 className="mt-1 break-words font-serif text-2xl leading-tight tracking-[-0.03em]">
                        {detail.run.goal || "Agent run"}
                      </h2>
                    </div>
                    <StopButton
                      status={detail.run.status}
                      pending={cancelMutation.isPending}
                      onStop={() =>
                        cancelMutation.mutate({
                          ...identity,
                          runId: detail.run.id,
                        })
                      }
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge
                      variant="outline"
                      className={STATUS_STYLES[detail.run.status]}
                    >
                      Status: {detail.run.status}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
                    >
                      Mode: {detail.run.mode}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#6a8478]">
                    Started {new Date(detail.run.startedAt).toLocaleString()}
                    {detail.run.finishedAt
                      ? `. Finished ${new Date(detail.run.finishedAt).toLocaleString()}.`
                      : ". Not finished yet."}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#36564a]">
                    {STATUS_EXPLANATIONS[detail.run.status]}
                  </p>

                  {offline && isActive && (
                    <Alert className="mt-4 border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]">
                      <AlertTitle>Connection offline, reconnecting</AlertTitle>
                      <AlertDescription className="text-[#7a5b12]">
                        Live events are paused. Polling for updates every 2
                        seconds in the meantime.
                      </AlertDescription>
                    </Alert>
                  )}

                  {(detail.run.errorCode || detail.run.errorMessage) && (
                    <Alert
                      variant="destructive"
                      className="mt-4 border-red-300 bg-red-50"
                    >
                      <AlertTitle>
                        Run error
                        {detail.run.errorCode
                          ? `: ${detail.run.errorCode}`
                          : ""}
                      </AlertTitle>
                      {detail.run.errorMessage && (
                        <AlertDescription className="text-red-700">
                          {detail.run.errorMessage}
                        </AlertDescription>
                      )}
                    </Alert>
                  )}
                </section>

                {sortedApprovals.length > 0 && (
                  <section
                    aria-label="Approvals"
                    className="space-y-3 rounded-3xl border border-[#d9e2d6] bg-[#fbfcf8] p-5"
                  >
                    <h3 className="font-serif text-2xl tracking-[-0.03em]">
                      Approvals
                    </h3>
                    {sortedApprovals.map(approval => (
                      <ApprovalCard
                        key={approval.id}
                        approval={approval}
                        pending={
                          (approveMutation.isPending &&
                            approveMutation.variables?.approvalId ===
                              approval.id) ||
                          (rejectMutation.isPending &&
                            rejectMutation.variables?.approvalId ===
                              approval.id)
                        }
                        onApprove={async (approvalId, options) => {
                          await approveMutation.mutateAsync({
                            ...identity,
                            approvalId,
                            note: options.note,
                            answer: options.answer,
                          });
                        }}
                        onReject={async (approvalId, note) => {
                          await rejectMutation.mutateAsync({
                            ...identity,
                            approvalId,
                            note,
                          });
                        }}
                      />
                    ))}
                  </section>
                )}

                <CostMeter
                  spent={detail.run.spent}
                  budget={detail.run.budget}
                />
                <RunTimeline detail={detail} liveEvents={liveEvents} />
                <SourceList
                  sources={detail.sources}
                  bibliography={bibliography}
                />

                {detail.outputs.length === 0 ? (
                  <section className="rounded-2xl border border-[#d9e2d6] bg-white p-4">
                    <h3 className="text-sm font-bold text-[#173029]">Output</h3>
                    <p className="mt-2 text-sm leading-6 text-[#587166]">
                      {isActive
                        ? "No output yet. The output appears here when the agent saves a draft."
                        : "This run did not save an output."}
                    </p>
                  </section>
                ) : (
                  detail.outputs.map(output => (
                    <OutputViewer
                      key={output.id}
                      output={output}
                      reviewPending={
                        reviewMutation.isPending &&
                        reviewMutation.variables?.outputId === output.id
                      }
                      showReviewerNote={!isAdmin}
                      onReview={async (
                        outputId: string,
                        decision: OutputReviewDecision,
                        note?: string
                      ) => {
                        try {
                          await reviewMutation.mutateAsync({
                            ...identity,
                            outputId,
                            decision,
                            note,
                          });
                        } catch {
                          // Error toast is shown by the mutation handler.
                        }
                      }}
                    />
                  ))
                )}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}

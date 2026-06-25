"use client";

import React from "react";
import { useIngestStream, type CorpusId } from "@/hooks/use-ingest-stream";
import { RepoProgressRow } from "./repo-progress-row";
import { PhaseIndicator } from "./phase-indicator";

// ---------------------------------------------------------------------------
// CorpusHealthSection — health status per corpus da GET /api/rag/health
// ---------------------------------------------------------------------------

interface CorpusHealthData {
  corpusId: string;
  lastIngestAt: string | null;
  chunkCount: number;
  repoCount: number;
  status: "ok" | "stale" | "empty";
}

interface HealthResponse {
  status: string;
  timestamp: string;
  corpora: Record<string, CorpusHealthData>;
}

type HealthState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "ok"; data: HealthResponse }
  | { phase: "error"; message: string };

function useCorpusHealth() {
  const [state, setState] = React.useState<HealthState>({ phase: "idle" });

  const refresh = React.useCallback(() => {
    setState({ phase: "loading" });
    fetch("/api/rag/health", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `HTTP ${res.status}`);
        }
        return res.json() as Promise<HealthResponse>;
      })
      .then((data) => setState({ phase: "ok", data }))
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setState({ phase: "error", message: msg });
      });
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  return { state, refresh };
}

const CORPUS_LABELS: Record<string, string> = {
  ai_logs: "AI_LOG",
  agents_md: "AGENTS.md",
  repo_configs: "Configs",
};

function StatusBadge({ status }: { status: "ok" | "stale" | "empty" }) {
  if (status === "ok") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
        ok
      </span>
    );
  }
  if (status === "stale") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
        stale
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
      empty
    </span>
  );
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CorpusHealthSection() {
  const { state, refresh } = useCorpusHealth();

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-700">Cronologia ingest</h3>
        <button
          type="button"
          onClick={refresh}
          disabled={state.phase === "loading"}
          className="text-xs text-blue-600 hover:text-blue-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {state.phase === "loading" ? "Aggiornamento…" : "Aggiorna"}
        </button>
      </div>

      {state.phase === "idle" || state.phase === "loading" ? (
        <div className="text-sm text-gray-400 py-3">Caricamento...</div>
      ) : state.phase === "error" ? (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          Errore: {state.message}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 pr-4 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Corpus
                </th>
                <th className="text-right py-2 pr-4 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Chunks
                </th>
                <th className="text-right py-2 pr-4 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Repo
                </th>
                <th className="text-left py-2 pr-4 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Ultimo ingest
                </th>
                <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(state.data.corpora).map(([id, h]) => (
                <tr key={id} className="border-b border-gray-100 last:border-0">
                  <td className="py-2 pr-4 text-gray-800 font-medium">
                    {CORPUS_LABELS[id] ?? id}
                  </td>
                  <td className="py-2 pr-4 text-right text-gray-600">
                    {h.chunkCount.toLocaleString("it-IT")}
                  </td>
                  <td className="py-2 pr-4 text-right text-gray-600">
                    {h.repoCount}
                  </td>
                  <td className="py-2 pr-4 text-gray-600 whitespace-nowrap">
                    {formatDate(h.lastIngestAt)}
                  </td>
                  <td className="py-2">
                    <StatusBadge status={h.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-gray-400 mt-2">
            Aggiornato alle {formatDate(state.data.timestamp)}
          </p>
        </div>
      )}
    </div>
  );
}

type CorpusChoice = "ai_logs" | "agents_md" | "repo_configs" | "all";

interface CorpusButton {
  id: CorpusChoice;
  label: string;
  description: string;
  emoji: string;
}

const CORPUS_BUTTONS: CorpusButton[] = [
  {
    id: "ai_logs",
    label: "Re-ingest AI_LOG",
    description:
      "Indicizza solo i file AI_LOG.md (decisioni, lezioni, pattern storici).",
    emoji: "📜",
  },
  {
    id: "agents_md",
    label: "Re-ingest AGENTS.md",
    description:
      "Indicizza solo i file AGENTS.md (convenzioni di codice, setup per agenti).",
    emoji: "🤖",
  },
  {
    id: "repo_configs",
    label: "Re-ingest Configs",
    description:
      "Indicizza i file di configurazione (package.json, tsconfig, GitHub workflows, ecc).",
    emoji: "⚙️",
  },
  {
    id: "all",
    label: "Re-ingest Tutto",
    description:
      "Indicizza tutti e 3 i corpus (AI_LOG + AGENTS.md + Configs).",
    emoji: "🔁",
  },
];

function corpusLabel(corpus: CorpusId): string {
  if (corpus === "ai_logs") return "AI_LOG";
  if (corpus === "agents_md") return "AGENTS.md";
  return "Configs";
}

export function IngestPanel() {
  const {
    phase,
    corpusRuns,
    repos,
    totalChunks,
    elapsedMs,
    error,
    start,
    reset,
    isRunning,
  } = useIngestStream();

  const [selectedCorpus, setSelectedCorpus] = React.useState<CorpusChoice | null>(null);

  const handleCorpusClick = (corpus: CorpusChoice) => {
    if (isRunning) return;
    setSelectedCorpus(corpus);
    void start(corpus);
  };

  const handleReset = () => {
    setSelectedCorpus(null);
    reset();
  };

  const totalChunksDone = repos
    .filter((r) => r.status === "done")
    .reduce((sum, r) => sum + (r.chunks ?? 0), 0);

  const expectedRepoCount = corpusRuns.reduce((sum, run) => sum + run.totalRepos, 0);
  const doneRepoCount = repos.filter((r) => r.status === "done").length;

  return (
    <div className="space-y-6">
      {/* Bottoni corpus */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {CORPUS_BUTTONS.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => handleCorpusClick(btn.id)}
            disabled={isRunning}
            className={`
              text-left p-4 rounded-lg border transition-all
              ${
                selectedCorpus === btn.id
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                  : "border-gray-200 bg-white hover:border-gray-300"
              }
              disabled:opacity-60 disabled:cursor-not-allowed
              focus:outline-none focus:ring-2 focus:ring-blue-500
            `}
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden="true">
                {btn.emoji}
              </span>
              <div>
                <div className="font-medium text-gray-900 text-sm">
                  {btn.label}
                </div>
                <div className="text-xs text-gray-500 mt-1 leading-snug">
                  {btn.description}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Stato job corrente */}
      {phase !== "idle" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <PhaseIndicator
              phase={phase}
              totalChunks={phase === "complete" ? totalChunks : undefined}
              totalElapsedMs={phase === "complete" ? elapsedMs : undefined}
            />
            {(phase === "complete" || phase === "error") && (
              <button
                type="button"
                onClick={handleReset}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Nuovo job
              </button>
            )}
          </div>

          {/* Errore globale */}
          {phase === "error" && error && (
            <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">
              <div className="font-medium mb-1">
                {"Errore durante l'ingest"}
              </div>
              <div className="text-xs">{error}</div>
            </div>
          )}

          {corpusRuns.length > 0 &&
            corpusRuns.map((run, runIdx) => (
              <div
                key={`${run.corpus}-${runIdx}`}
                className="bg-white rounded-lg border border-gray-200 overflow-hidden mb-4"
              >
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex justify-between items-center gap-2">
                  <h3 className="text-sm font-medium text-gray-700">
                    {corpusLabel(run.corpus)} ({run.repos.length} / {run.totalRepos})
                  </h3>
                  {run.phase === "complete" &&
                    run.totalChunks !== undefined &&
                    run.elapsedMs !== undefined && (
                      <span className="text-xs text-gray-500 shrink-0">
                        {run.totalChunks} chunk · {(run.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  {run.phase === "embedding" && (
                    <span className="text-xs text-blue-600 shrink-0">🧮 Embedding</span>
                  )}
                  {run.phase === "upserting" && (
                    <span className="text-xs text-blue-600 shrink-0">💾 Upserting</span>
                  )}
                  {run.phase === "running" && (
                    <span className="text-xs text-gray-500 shrink-0">In corso…</span>
                  )}
                  {run.phase === "error" && (
                    <span className="text-xs text-red-600 shrink-0">Errore</span>
                  )}
                </div>
                <div>
                  {run.repos.map((r) => (
                    <RepoProgressRow key={r.repo} progress={r} />
                  ))}
                </div>
              </div>
            ))}

          {corpusRuns.length === 0 && isRunning && (
            <div className="text-sm text-gray-500 bg-gray-50 border border-dashed border-gray-300 rounded p-4">
              Preparazione job…
            </div>
          )}

          {corpusRuns.length > 1 && phase === "complete" && totalChunks !== undefined && elapsedMs !== undefined && (
            <div className="text-sm text-gray-600 border-t pt-3">
              Totale: {totalChunks} chunk · {(elapsedMs / 1000).toFixed(1)}s
            </div>
          )}

          {/* Summary durante running */}
          {isRunning && corpusRuns.length > 0 && (
            <div className="text-xs text-gray-500">
              {doneRepoCount} di {expectedRepoCount || repos.length} completati
              {totalChunksDone > 0 && ` · ${totalChunksDone} chunk finora`}
            </div>
          )}
        </div>
      )}

      {phase === "idle" && (
        <div className="text-sm text-gray-500 bg-gray-50 border border-dashed border-gray-300 rounded p-4">
          {"Seleziona un'opzione sopra per avviare il re-ingest."}
        </div>
      )}

      <CorpusHealthSection />
    </div>
  );
}

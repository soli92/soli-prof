/**
 * GET /api/rag/health
 *
 * Restituisce lo stato dell'ultimo ingest per ciascun corpus.
 *
 * Auth: cookie admin session (dal browser admin panel) oppure header x-api-key
 * contro RAG_API_KEY (per client esterni, CLI, altri applicativi).
 *
 * Response 200:
 *   {
 *     status: "ok",
 *     timestamp: string,          // ISO 8601
 *     corpora: {
 *       ai_logs: CorpusHealth,
 *       agents_md: CorpusHealth,
 *       repo_configs: CorpusHealth,
 *     }
 *   }
 */

import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminSession } from "@/lib/admin-session";
import {
  CORPUS_REGISTRY,
  getCorpusHealth,
  InvalidApiKeyError,
  RagServiceError,
  type CorpusHealth,
  type CorpusId,
} from "@/lib/rag-service";

export const runtime = "nodejs";
export const maxDuration = 30;

function checkAuth(req: NextRequest): void {
  const sessionCookie = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSession(sessionCookie)) {
    return;
  }

  const expected = process.env.RAG_API_KEY;
  if (!expected) {
    throw new RagServiceError("Server misconfigured: RAG_API_KEY env var missing");
  }
  const received = req.headers.get("x-api-key");
  if (received && received === expected) {
    return;
  }

  throw new InvalidApiKeyError();
}

export async function GET(req: NextRequest) {
  try {
    checkAuth(req);
  } catch (err) {
    if (err instanceof InvalidApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof RagServiceError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Auth error" }, { status: 500 });
  }

  try {
    const corpusIds = Object.keys(CORPUS_REGISTRY) as CorpusId[];
    const results = await Promise.all(corpusIds.map((id) => getCorpusHealth(id)));

    const corpora = Object.fromEntries(
      corpusIds.map((id, i) => [id, results[i]])
    ) as Record<CorpusId, CorpusHealth>;

    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
        corpora,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[rag/health] unexpected error:", err);
    const msg = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

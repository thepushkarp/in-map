import { NextResponse } from "next/server";
import { isAdminAuthenticated, requireAdminMutation } from "@/lib/admin-auth";
import type { CatalogueDocument } from "@/lib/catalogue";
import {
  loadAdminCatalogue,
  saveCatalogue,
  StoreConfigError,
  StoreConflictError,
  StoreValidationError,
} from "@/lib/catalogue-store";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const data = await loadAdminCatalogue();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Failed to load catalogue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminMutation(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }
  const payload = body as {
    catalogue?: CatalogueDocument;
    baseSha?: string;
    commitMessage?: string;
    stagingReceipts?: unknown[];
  };

  if (!payload.catalogue || typeof payload.baseSha !== "string" || !payload.baseSha) {
    return NextResponse.json(
      { error: "Missing catalogue document or baseSha." },
      { status: 400 },
    );
  }

  try {
    const result = await saveCatalogue({
      catalogue: payload.catalogue,
      baseSha: payload.baseSha,
      commitMessage: typeof payload.commitMessage === "string" ? payload.commitMessage : undefined,
      stagingReceipts: Array.isArray(payload.stagingReceipts) ? payload.stagingReceipts : [],
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreValidationError) {
      return NextResponse.json(
        { error: err.message, issues: err.issues },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (err instanceof StoreConflictError) {
      return NextResponse.json(
        { error: err.message, currentHeadSha: err.currentHeadSha },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (err instanceof StoreConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Failed to save catalogue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

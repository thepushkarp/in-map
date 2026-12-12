import { NextResponse } from "next/server";
import { requireAdminMutation } from "@/lib/admin-auth";
import {
  restoreRevision,
  StoreConfigError,
  StoreConflictError,
  StoreNotFoundError,
  StoreValidationError,
} from "@/lib/catalogue-store";

export async function POST(
  request: Request,
  context: { params: Promise<{ sha: string }> },
) {
  const auth = await requireAdminMutation(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const { sha } = await context.params;
  let baseSha = "";
  try {
    const body = (await request.json()) as { baseSha?: unknown };
    if (typeof body.baseSha === "string") baseSha = body.baseSha;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!baseSha) {
    return NextResponse.json({ error: "Missing baseSha." }, { status: 400 });
  }

  try {
    const result = await restoreRevision({ targetSha: sha, baseSha });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreValidationError) {
      return NextResponse.json(
        { error: err.message, issues: err.issues },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (err instanceof StoreNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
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
    const message = err instanceof Error ? err.message : "Failed to restore revision.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

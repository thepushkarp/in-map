import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  getRevisionDiff,
  StoreConfigError,
  StoreNotFoundError,
  StoreValidationError,
} from "@/lib/catalogue-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sha: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { sha } = await context.params;

  try {
    const detail = await getRevisionDiff(sha);
    return NextResponse.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof StoreNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof StoreConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Failed to inspect revision.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listRevisions, StoreConfigError } from "@/lib/catalogue-store";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const revisions = await listRevisions({ limit: 30 });
    return NextResponse.json({ revisions }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Failed to load revisions.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

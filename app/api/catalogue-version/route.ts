import { connection, NextResponse } from "next/server";
import { loadPublishedCatalogueVersion } from "@/lib/catalogue-store";

export async function GET() {
  // Always evaluate at request time while reading from the shared tagged catalogue cache.
  await connection();
  const version = await loadPublishedCatalogueVersion();
  return NextResponse.json(version, {
    headers: { "Cache-Control": "no-store" },
  });
}

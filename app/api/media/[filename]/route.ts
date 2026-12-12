import { loadPublishedMediaBytes } from "@/lib/catalogue-store";

export async function GET(
  request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const reqUrl = new URL(request.url);
  const requestedVersion = reqUrl.searchParams.get("v")?.trim() || null;

  try {
    const media = await loadPublishedMediaBytes(filename);
    if (!media) {
      return new Response("Not found", { status: 404 });
    }

    const versionMatches =
      Boolean(requestedVersion) && requestedVersion === media.contentTag;

    return new Response(new Uint8Array(media.bytes), {
      status: 200,
      headers: {
        "Content-Type": media.mimeType,
        "X-Content-Type-Options": "nosniff",
        ETag: `"${media.contentTag}"`,
        "Cache-Control": versionMatches
          ? "public, max-age=31536000, s-maxage=31536000, immutable"
          : "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
      },
    });
  } catch (err) {
    console.error("[api/media] error serving", filename, err);
    return new Response("Unable to load media", { status: 502 });
  }
}

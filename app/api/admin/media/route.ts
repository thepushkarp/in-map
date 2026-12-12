import { NextResponse } from "next/server";
import { requireAdminMutation } from "@/lib/admin-auth";
import {
  stageMediaFile,
  StoreConfigError,
  StoreValidationError,
} from "@/lib/catalogue-store";
import { MAX_IMAGE_BYTES } from "@/lib/image-verify";

export async function POST(request: Request) {
  const auth = await requireAdminMutation(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data upload." }, { status: 400 });
  }

  const file = formData.get("file");
  const siteIdRaw = formData.get("siteId");
  const siteId = typeof siteIdRaw === "string" ? siteIdRaw : "site";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file." }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Image exceeds the 3.5 MB upload limit." },
      { status: 413 },
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const receipt = await stageMediaFile(Buffer.from(arrayBuffer), siteId);
    return NextResponse.json({ receipt }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreValidationError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    if (err instanceof StoreConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Image upload failed.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

import { createHash } from "node:crypto";

export const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024; // 3.5 MB (safely under Vercel's 4.5 MB limit)
export const MAX_IMAGE_DIMENSION = 6000;
export const MAX_IMAGE_PIXELS = 25_000_000;

export type VerifiedImage = {
  ext: "jpg" | "png" | "webp";
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  sha256: string;
};

type DetectedFormat = {
  ext: "jpg" | "png" | "webp";
  mimeType: "image/jpeg" | "image/png" | "image/webp";
};

export function detectImageFormat(buffer: Buffer): DetectedFormat | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: "png", mimeType: "image/png" };
  }

  // WebP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mimeType: "image/webp" };
  }

  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString("ascii") !== "IHDR") return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) return null;
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) return null;
    const marker = buf[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > buf.length) return null;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) return null;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += segLen;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X" && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === "VP8 " && buf.length >= 30) {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === "VP8L" && buf.length >= 25) {
    if (buf[20] !== 0x2f) return null;
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }
  return null;
}

/**
 * Verifies uploaded image bytes: enforces size cap, magic-byte format allowlist
 * (JPEG/PNG/WebP only — no SVG), actual pixel decoding via `sharp` when available,
 * and dimension / pixel-count limits.
 */
export async function verifyUploadedImage(buffer: Buffer): Promise<VerifiedImage> {
  if (buffer.length === 0) {
    throw new Error("Uploaded image file is empty.");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds the 3.5 MB upload limit.");
  }

  const format = detectImageFormat(buffer);
  if (!format) {
    throw new Error("Unsupported image format. Please upload a JPEG, PNG, or WebP photograph.");
  }

  let width: number | undefined;
  let height: number | undefined;

  // Prefer full pixel-decode verification via sharp (bundled alongside Next.js)
  let sharpAvailable = false;
  try {
    const sharpMod = await import("sharp");
    const sharpFn = sharpMod.default;
    sharpAvailable = true;
    const instance = sharpFn(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" });
    const meta = await instance.metadata();
    // Force actual pixel decode (1x1 thumbnail) to catch truncated/corrupt image payloads
    await instance.clone().resize(1, 1).raw().toBuffer();

    const expectedSharpFormat = format.ext === "jpg" ? "jpeg" : format.ext;
    if (meta.format !== expectedSharpFormat) {
      throw new Error("Image file header does not match its decoded format.");
    }
    width = meta.width;
    height = meta.height;
  } catch (err) {
    if (sharpAvailable) {
      throw new Error(
        err instanceof Error && err.message
          ? `Image could not be decoded: ${err.message}`
          : "Image file appears corrupted or exceeds pixel safety limits.",
      );
    }
  }

  if (!width || !height) {
    const dims =
      format.ext === "png"
        ? parsePngDimensions(buffer)
        : format.ext === "jpg"
          ? parseJpegDimensions(buffer)
          : parseWebpDimensions(buffer);
    if (!dims) {
      throw new Error("Could not read valid image dimensions.");
    }
    width = dims.width;
    height = dims.height;
  }

  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new Error(`Image dimensions (${width}×${height}) exceed ${MAX_IMAGE_DIMENSION}px limit.`);
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new Error(`Image exceeds the maximum ${MAX_IMAGE_PIXELS.toLocaleString()} pixel limit.`);
  }

  const sha256 = createHash("sha256").update(buffer).digest("hex");
  return {
    ext: format.ext,
    mimeType: format.mimeType,
    width,
    height,
    sha256,
  };
}

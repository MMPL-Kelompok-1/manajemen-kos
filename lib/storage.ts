import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/errors";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

type UploadFolder = "rooms" | "proofs";

type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
};

function getS3Config(): S3Config | null {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim();
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim();
  const publicUrl = process.env.STORAGE_PUBLIC_URL?.trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicUrl) {
    return null;
  }
  return {
    endpoint,
    region: process.env.STORAGE_REGION?.trim() || "auto",
    bucket,
    accessKeyId,
    secretAccessKey,
    publicUrl: publicUrl.replace(/\/+$/, ""),
  };
}

export function detectImageMimeFromBytes(
  buffer: Uint8Array,
): { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export function isSafeImageUrl(url: string): boolean {
  const value = url.trim();
  if (!value || value.length > 500) return false;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..") && !value.includes("\\");
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

async function uploadToS3(
  config: S3Config,
  key: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const endpointUrl = new URL(config.endpoint);
  const basePath = endpointUrl.pathname.replace(/\/+$/, "");
  const segments = [
    ...basePath.split("/").filter(Boolean),
    config.bucket,
    ...key.split("/").filter(Boolean),
  ];
  const canonicalUri = `/${segments.map((segment) => encodeURIComponent(segment)).join("/")}`;
  const targetUrl = `${endpointUrl.origin}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(buffer);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${endpointUrl.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(targetUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(buffer),
  });

  if (!response.ok) {
    throw new ApiError("Gagal mengunggah file ke object storage.", 502);
  }

  return `${config.publicUrl}/${key}`;
}

export async function uploadImage(file: File, folder: UploadFolder): Promise<string> {
  if (file.size <= 0) {
    throw new ApiError("File gambar kosong", 400);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ApiError("Ukuran gambar maksimal 5 MB", 400);
  }
  if (!ALLOWED_MIME.has(file.type)) {
    throw new ApiError("Format gambar harus JPG, PNG, atau WebP", 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageMimeFromBytes(buffer);
  if (!detected || detected.mime !== file.type) {
    throw new ApiError("Isi file bukan gambar JPG, PNG, atau WebP yang valid", 400);
  }

  const filename = `${randomUUID()}.${detected.ext}`;
  const key = `${folder}/${filename}`;
  const s3 = getS3Config();

  if (s3) {
    return uploadToS3(s3, key, buffer, detected.mime);
  }

  if (process.env.NODE_ENV === "production") {
    throw new ApiError(
      "Penyimpanan file (STORAGE_*) belum dikonfigurasi di environment production.",
      500,
    );
  }

  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), buffer);
  return `/uploads/${folder}/${filename}`;
}

import crypto from "node:crypto";

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data, "utf8").digest("hex");
}

function getSignatureKey(
  secretKey: string,
  dateStamp: string,
  region: string,
  service: string
): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

export function isR2Configured(): boolean {
  const hasEndpointOrAccount = Boolean(
    process.env.S3_ENDPOINT || process.env.R2_ACCOUNT_ID
  );
  return Boolean(
    hasEndpointOrAccount &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

export interface PresignPutOptions {
  key: string;
  contentType: string;
  expiresIn?: number;
}

export interface PresignPutResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresIn: number;
}

export function createPresignedPutUrl({
  key,
  contentType,
  expiresIn = 300,
}: PresignPutOptions): PresignPutResult {
  const accountId = process.env.R2_ACCOUNT_ID || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || "";
  const bucket = process.env.R2_BUCKET_NAME || "";
  const region = process.env.S3_REGION || "auto";
  const endpointRaw =
    process.env.S3_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;
  const endpointUrl = new URL(endpointRaw);
  const host = endpointUrl.host;

  const now = new Date();
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const amzDate = iso.slice(0, 15) + "Z";
  const dateStamp = iso.slice(0, 8);

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const encodedKeyPath = key
    .split("/")
    .filter(Boolean)
    .map(encodeRfc3986)
    .join("/");
  const canonicalUri = `/${encodeRfc3986(bucket)}/${encodedKeyPath}`;

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresIn),
    "X-Amz-SignedHeaders": "content-type;host",
  };

  const canonicalQueryString = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
    .join("&");

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const signedHeaders = "content-type;host";

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSignatureKey(secretAccessKey, dateStamp, region, "s3");
  const signature = hmacSha256(signingKey, stringToSign).toString("hex");

  const uploadUrl = `${endpointUrl.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;

  const publicBase = process.env.R2_PUBLIC_URL?.replace(/\/+$/, "");
  const publicUrl = publicBase
    ? `${publicBase}/${encodedKeyPath}`
    : `${endpointUrl.origin}${canonicalUri}`;

  return {
    uploadUrl,
    publicUrl,
    key,
    expiresIn,
  };
}

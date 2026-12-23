import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const bucket = process.env.STORAGE_S3_BUCKET;

// Lazily built so builds and routes that never touch storage don't need the
// credentials.
let client: S3Client | null = null;

function s3() {
  if (!bucket || !process.env.STORAGE_S3_ACCESS_KEY_ID) {
    throw new Error("S3 storage is not configured (STORAGE_S3_*)");
  }
  client ??= new S3Client({
    region: process.env.STORAGE_S3_REGION ?? "us-east-1",
    endpoint: process.env.STORAGE_S3_ENDPOINT || undefined,
    // Self-hosted S3-compatible servers rarely do virtual-host buckets.
    forcePathStyle: Boolean(process.env.STORAGE_S3_ENDPOINT),
    credentials: {
      accessKeyId: process.env.STORAGE_S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.STORAGE_S3_SECRET_ACCESS_KEY ?? "",
    },
  });
  return client;
}

export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

/** The object as a web stream, or `null` when it doesn't exist. */
export async function getObject(key: string) {
  try {
    const object = await s3().send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    if (!object.Body) return null;
    return {
      body: object.Body.transformToWebStream(),
      contentType: object.ContentType ?? "application/octet-stream",
      contentLength: object.ContentLength,
      etag: object.ETag,
    };
  } catch (error) {
    if (error instanceof NoSuchKey) return null;
    throw error;
  }
}

/** How much is stored under these key prefixes, in bytes. */
export async function storedBytes(prefixes: string[]) {
  const sizes = await Promise.all(
    prefixes.map(async (prefix) => {
      let total = 0;
      let next: string | undefined;
      do {
        const page = await s3().send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: next,
          }),
        );
        for (const object of page.Contents ?? []) total += object.Size ?? 0;
        next = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (next);
      return total;
    }),
  );
  return sizes.reduce((sum, size) => sum + size, 0);
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

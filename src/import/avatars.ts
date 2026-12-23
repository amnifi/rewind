import {
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export type ObjectStore = {
  get(key: string): Promise<{ body: Uint8Array; contentType?: string } | null>;
  put(key: string, body: Uint8Array, contentType?: string): Promise<void>;
};

/** Copies each avatar object between stores under the same key. Idempotent. */
export async function copyAvatars(
  items: { key: string; userId: string }[],
  from: ObjectStore,
  to: ObjectStore,
): Promise<{
  copied: string[];
  missing: { key: string; userId: string }[];
}> {
  const copied: string[] = [];
  const missing: { key: string; userId: string }[] = [];
  for (const item of items) {
    const object = await from.get(item.key);
    if (!object) {
      missing.push(item);
      continue;
    }
    await to.put(item.key, object.body, object.contentType);
    copied.push(item.key);
  }
  return { copied, missing };
}

export function s3ObjectStore(cfg: {
  bucket: string;
  region?: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
}): ObjectStore {
  const client = new S3Client({
    region: cfg.region ?? "us-east-1",
    endpoint: cfg.endpoint || undefined,
    // Self-hosted S3-compatible servers rarely do virtual-host buckets.
    forcePathStyle: Boolean(cfg.endpoint),
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  return {
    async get(key) {
      try {
        const object = await client.send(
          new GetObjectCommand({ Bucket: cfg.bucket, Key: key }),
        );
        if (!object.Body) return null;
        return {
          body: await object.Body.transformToByteArray(),
          contentType: object.ContentType,
        };
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: cfg.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    },
  };
}

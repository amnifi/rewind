import { Queue, type RedisOptions } from "bullmq";

/**
 * BullMQ on Dragonfly (any Redis works too). Shared by the app, which only
 * adds jobs, and the worker (`src/worker.ts`), which runs them. Nothing here
 * imports Next.js, so the worker can load it under plain Node.
 *
 * Dragonfly runs with `--cluster_mode=emulated --lock_on_hashtags`: every key
 * of a queue then shares the `{rewind}` hash tag in its prefix, so BullMQ's
 * Lua scripts lock one tag instead of the whole store.
 */

export const BACKUP_QUEUE = "backup";
const PREFIX = "{rewind}";

/** Job names on the backup queue. */
export const BACKUP_JOB = "backup";
export const RESTORE_JOB = "restore";

export type BackupJobData = {
  userId: string;
  /** The `backup_run` row; scheduled jobs have none and make their own. */
  runId?: string;
};
export type RestoreJobData = { userId: string; runId: string; fileId: string };

/** Whether `REDIS_URL` is set, so pages can say backups are off. */
export function queueConfigured() {
  return Boolean(process.env.REDIS_URL);
}

/** `redis://[user:password@]host:port[/db]`, or `rediss://` for TLS. */
export function redisConnection(): RedisOptions {
  const value = process.env.REDIS_URL;
  if (!value) throw new Error("REDIS_URL is not set.");
  const url = new URL(value);
  const db = Number(url.pathname.slice(1));
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: Number.isInteger(db) ? db : 0,
    tls: url.protocol === "rediss:" ? {} : undefined,
    // Required by BullMQ for blocking connections; harmless on the queue.
    maxRetriesPerRequest: null,
  };
}

export const queuePrefix = PREFIX;

// One queue per process, kept across dev reloads.
const globalForQueue = globalThis as unknown as {
  backupQueue?: Queue<BackupJobData | RestoreJobData>;
};

export function backupQueue() {
  globalForQueue.backupQueue ??= new Queue<BackupJobData | RestoreJobData>(
    BACKUP_QUEUE,
    {
      connection: redisConnection(),
      prefix: PREFIX,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        // Bull Board shows recent history; older jobs live on in backup_run.
        removeOnComplete: { age: 7 * 24 * 3600, count: 1000 },
        removeOnFail: { age: 30 * 24 * 3600, count: 5000 },
      },
    },
  );
  return globalForQueue.backupQueue;
}

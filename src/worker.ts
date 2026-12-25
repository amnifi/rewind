import { type Job, Worker } from "bullmq";
import {
  ANALYTICS_QUEUE,
  type ForgetJob,
  sendForget,
} from "@/lib/analytics-forget";
import { runBackupJob, runRestoreJob } from "@/lib/backup-jobs";
import { syncAllSchedules } from "@/lib/backups";
import {
  BACKUP_JOB,
  BACKUP_QUEUE,
  type BackupJobData,
  queuePrefix,
  RESTORE_JOB,
  type RestoreJobData,
  redisConnection,
} from "@/lib/queue";

/**
 * The background worker: runs the backup queue's jobs (Google Drive backups
 * and restores). A process of its own, apart from the web server, so a slow
 * backup never holds up a page: `pnpm worker` locally, the `rewind-worker`
 * service in production. Several can run side by side; each job goes to one.
 */

const CONCURRENCY = Number(process.env.BACKUP_WORKER_CONCURRENCY ?? 2);

async function main() {
  const worker = new Worker<BackupJobData | RestoreJobData>(
    BACKUP_QUEUE,
    async (job: Job) => {
      switch (job.name) {
        case BACKUP_JOB:
          return runBackupJob(job as Job<BackupJobData>);
        case RESTORE_JOB:
          return runRestoreJob(job as Job<RestoreJobData>);
        default:
          throw new Error(`Unknown job: ${job.name}`);
      }
    },
    {
      connection: redisConnection(),
      prefix: queuePrefix,
      concurrency: CONCURRENCY,
      // A restore of a big workspace can take a while.
      lockDuration: 5 * 60_000,
    },
  );

  worker.on("failed", (job, error) => {
    console.error(`[worker] ${job?.name} ${job?.id} failed: ${error.message}`);
  });
  worker.on("error", (error) => console.error("[worker]", error));

  // Deletes a person's analytics after their account.
  const analyticsWorker = new Worker<ForgetJob>(
    ANALYTICS_QUEUE,
    (job) => sendForget(job.data.userId),
    { connection: redisConnection(), prefix: queuePrefix },
  );
  analyticsWorker.on("failed", (job, error) => {
    console.error(`[analytics] deletion ${job?.id} failed: ${error.message}`);
  });
  analyticsWorker.on("error", (error) => console.error("[analytics]", error));

  await syncAllSchedules();
  console.log(`[worker] backup queue ready (concurrency ${CONCURRENCY})`);

  const stop = async (signal: string) => {
    console.log(`[worker] ${signal}: finishing running jobs`);
    await Promise.all([worker.close(), analyticsWorker.close()]);
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop("SIGTERM"));
  process.on("SIGINT", () => void stop("SIGINT"));
}

main().catch((error) => {
  console.error("[worker] failed to start", error);
  process.exit(1);
});

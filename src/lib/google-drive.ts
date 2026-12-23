/**
 * Google Drive for backups, over plain fetch. The app asks only for
 * `drive.file`: it sees and changes the files it made itself, nothing else
 * in the user's Drive. Uses the same OAuth client as Sign in with Google
 * (`GOOGLE_CLIENT_ID`), with its own redirect URI and its own tokens, so
 * connecting Drive doesn't add a way to sign in.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.file",
];

const FOLDER_MIME = "application/vnd.google-apps.folder";
const FOLDER_NAME = "Rewind backups";
/** `appProperties` key marking a file as one of our backups. */
const BACKUP_MARK = "notesBackup";

export function driveConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

function baseURL() {
  return process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

/**
 * An absolute app URL for redirects. Not from `request.url`: behind the
 * production proxy that's the server's own `http://localhost:3000`.
 */
export function appUrl(path: string) {
  return new URL(path, baseURL());
}

export const DRIVE_CALLBACK_PATH = "/api/backup/google/callback";

function redirectUri() {
  return `${baseURL()}${DRIVE_CALLBACK_PATH}`;
}

/** Google said the grant is gone (revoked, expired): connect again. */
export class DriveAuthError extends Error {
  constructor(message = "Google Drive access was removed. Connect it again.") {
    super(message);
    this.name = "DriveAuthError";
  }
}

export function driveAuthUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID as string,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    // A refresh token comes only with offline access, and Google hands one
    // out again only when it asks for consent.
    access_type: "offline",
    prompt: "consent select_account",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

async function tokenRequest(body: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID as string,
      client_secret: process.env.GOOGLE_CLIENT_SECRET as string,
      ...body,
    }),
  });
  const data = (await response.json()) as TokenResponse;
  if (data.error === "invalid_grant") throw new DriveAuthError();
  if (!response.ok || !data.access_token) {
    throw new Error(
      `Google token request failed: ${data.error_description ?? data.error ?? response.status}`,
    );
  }
  return data;
}

/** Trades the callback's code for tokens and the account's address. */
export async function exchangeDriveCode(code: string) {
  const tokens = await tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
  });
  if (!tokens.refresh_token) {
    throw new Error(
      "Google didn't grant offline access. Try connecting again.",
    );
  }
  if (!tokens.scope?.split(" ").includes(SCOPES[2])) {
    throw new Error(
      "Drive access wasn't granted. Connect again and allow access to files Rewind creates.",
    );
  }
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const info = response.ok
    ? ((await response.json()) as { email?: string })
    : {};
  return { refreshToken: tokens.refresh_token, email: info.email ?? null };
}

export async function driveAccessToken(refreshToken: string) {
  const tokens = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  return tokens.access_token;
}

/** Best effort: the grant is dropped on our side either way. */
export async function revokeDriveToken(refreshToken: string) {
  await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken }),
  }).catch(() => {});
}

async function drive<T>(
  token: string,
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...init.headers },
  });
  if (response.status === 401) throw new DriveAuthError();
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Google Drive ${response.status}: ${text.slice(0, 300)}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/**
 * The backups folder: the saved one while it's still there and not in the
 * trash, else a new one. Returns its id.
 */
export async function ensureBackupFolder(
  token: string,
  folderId: string | null,
) {
  if (folderId) {
    try {
      const folder = await drive<{ trashed?: boolean }>(
        token,
        `${FILES_URL}/${encodeURIComponent(folderId)}?fields=id,trashed`,
      );
      if (!folder.trashed) return folderId;
    } catch (error) {
      if (error instanceof DriveAuthError) throw error;
    }
  }
  const created = await drive<{ id: string }>(token, `${FILES_URL}?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  return created.id;
}

export type DriveBackupFile = {
  id: string;
  name: string;
  size: number;
  createdTime: string;
};

type RawFile = { id: string; name: string; size?: string; createdTime: string };

const fileOf = (file: RawFile): DriveBackupFile => ({
  id: file.id,
  name: file.name,
  size: Number(file.size ?? 0),
  createdTime: file.createdTime,
});

/** Uploads one backup into the folder, marked as belonging to `userId`. */
export async function uploadBackup(
  token: string,
  folderId: string,
  userId: string,
  name: string,
  body: Uint8Array,
) {
  const boundary = `rewind-${crypto.randomUUID()}`;
  const metadata = {
    name,
    parents: [folderId],
    mimeType: "application/zip",
    appProperties: { [BACKUP_MARK]: "1", notesUser: userId },
  };
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/zip\r\n\r\n`,
    ),
    Buffer.from(body),
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const file = await drive<RawFile>(
    token,
    `${UPLOAD_URL}?uploadType=multipart&fields=id,name,size,createdTime`,
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: payload,
    },
  );
  return fileOf(file);
}

/** This user's backups in their Drive, newest first. */
export async function listBackupFiles(token: string, userId: string) {
  const q = [
    `appProperties has { key='${BACKUP_MARK}' and value='1' }`,
    // Ids are UUIDs; quotes can't break out of the query.
    `appProperties has { key='notesUser' and value='${userId.replace(/'/g, "")}' }`,
    "trashed = false",
  ].join(" and ");
  const files: DriveBackupFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q,
      orderBy: "createdTime desc",
      fields: "nextPageToken,files(id,name,size,createdTime)",
      pageSize: "100",
      spaces: "drive",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await drive<{ files: RawFile[]; nextPageToken?: string }>(
      token,
      `${FILES_URL}?${params}`,
    );
    files.push(...page.files.map(fileOf));
    pageToken = page.nextPageToken;
  } while (pageToken && files.length < 1000);
  return files;
}

/** A backup's metadata, or null when it isn't one of this user's. */
export async function getBackupFile(
  token: string,
  userId: string,
  fileId: string,
) {
  try {
    const file = await drive<
      RawFile & { trashed?: boolean; appProperties?: Record<string, string> }
    >(
      token,
      `${FILES_URL}/${encodeURIComponent(fileId)}?fields=id,name,size,createdTime,trashed,appProperties`,
    );
    const mine =
      file.appProperties?.[BACKUP_MARK] === "1" &&
      file.appProperties.notesUser === userId;
    return mine && !file.trashed ? fileOf(file) : null;
  } catch (error) {
    if (error instanceof DriveAuthError) throw error;
    return null;
  }
}

export async function downloadBackup(token: string, fileId: string) {
  const response = await fetch(
    `${FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (response.status === 401) throw new DriveAuthError();
  if (!response.ok) {
    throw new Error(`Couldn't download the backup (${response.status}).`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/** Moves a backup to the Drive trash, where Google keeps it 30 days. */
export async function trashBackupFile(token: string, fileId: string) {
  await drive<unknown>(
    token,
    `${FILES_URL}/${encodeURIComponent(fileId)}?fields=id`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    },
  );
}

/** Deletes for good: used to drop backups past the user's limit. */
export async function deleteBackupFile(token: string, fileId: string) {
  await drive<void>(token, `${FILES_URL}/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
  });
}

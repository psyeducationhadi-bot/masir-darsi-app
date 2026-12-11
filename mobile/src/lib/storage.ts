import * as FileSystem from 'expo-file-system/legacy';
import type { PersistedState } from '@/types/app';

// Safe runtime load for expo-sqlite (falls back smoothly in non-native Node tests)
type SQLiteDatabase = {
  execAsync: (sql: string) => Promise<void>;
  runAsync: (sql: string, ...params: (string | number | null)[]) => Promise<unknown>;
  getFirstAsync: <T>(sql: string, ...params: (string | number | null)[]) => Promise<T | null>;
  withTransactionAsync: (task: () => Promise<void>) => Promise<void>;
};

let SQLiteModule: { openDatabaseAsync: (name: string) => Promise<SQLiteDatabase> } | null = null;
try {
  SQLiteModule = require('expo-sqlite');
} catch {
  SQLiteModule = null;
}

const DB_NAME = 'masir_balini_v5.db';
export const STATE_URI = `${FileSystem.documentDirectory ?? ''}masir-balini-state.json`;
export const STATE_TMP_URI = `${FileSystem.documentDirectory ?? ''}masir-balini-state.json.tmp`;
export const AUTO_BACKUP_URI = `${FileSystem.documentDirectory ?? ''}masir-balini-auto-backup.json`;
export const MANUAL_BACKUP_URI = `${FileSystem.documentDirectory ?? ''}masir-balini-backup.json`;
export const LEGACY_ARCHIVE_URI = `${FileSystem.documentDirectory ?? ''}masir-balini-state-v4-archive.json`;
export const MEDIA_DIR_URI = `${FileSystem.documentDirectory ?? ''}error-media/`;

let dbPromise: Promise<SQLiteDatabase | null> | null = null;

async function getDb(): Promise<SQLiteDatabase | null> {
  if (!SQLiteModule) return null;
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
        const db = await SQLiteModule.openDatabaseAsync(DB_NAME);
        await db.execAsync(`
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = FULL;
          CREATE TABLE IF NOT EXISTS kv_store (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS study_logs_idx (
            id TEXT PRIMARY KEY NOT NULL,
            day_id INTEGER NOT NULL,
            task INTEGER NOT NULL,
            course TEXT NOT NULL,
            duration_minutes INTEGER NOT NULL,
            studied_iso TEXT NOT NULL,
            created_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS review_logs_idx (
            id TEXT PRIMARY KEY NOT NULL,
            unit_id TEXT NOT NULL,
            step INTEGER NOT NULL,
            reviewed_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS test_errors_idx (
            id TEXT PRIMARY KEY NOT NULL,
            course TEXT NOT NULL,
            topic TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
          );
        `);
        return db;
      } catch {
        return null;
      }
    })();
  }
  return dbPromise;
}

/**
 * Atomically writes JSON payload to temp file, verifies parse, and moves over target.
 */
async function writeJsonAtomic(targetUri: string, payload: string): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const tmpUri = `${targetUri}.tmp`;
  await FileSystem.writeAsStringAsync(tmpUri, payload);
  // Sanity parse check before swapping
  JSON.parse(payload);
  try {
    const existing = await FileSystem.getInfoAsync(targetUri);
    if (existing.exists) {
      await FileSystem.deleteAsync(targetUri, { idempotent: true });
    }
  } catch {
    // ignore cleanup issues
  }
  await FileSystem.moveAsync({ from: tmpUri, to: targetUri });
}

/**
 * Saves the entire application state with dual durability:
 * 1. SQLite WAL ACID transaction (primary)
 * 2. Atomic JSON file + shadow auto-backup (secondary safety net)
 */
export async function persistStateDurably(state: PersistedState): Promise<string> {
  const nowIso = new Date().toISOString();
  const stampedState: PersistedState = { ...state, lastSavedAt: nowIso };
  const payload = JSON.stringify(stampedState);

  // 1. Primary SQLite ACID transaction
  const db = await getDb();
  if (db) {
    try {
      await db.withTransactionAsync(async () => {
        await db.runAsync(
          'INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)',
          'app_snapshot',
          payload,
          nowIso,
        );
        await db.runAsync('DELETE FROM study_logs_idx');
        for (const l of stampedState.studyLogs) {
          await db.runAsync(
            'INSERT OR REPLACE INTO study_logs_idx (id, day_id, task, course, duration_minutes, studied_iso, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            l.id,
            l.dayId,
            l.task,
            l.course,
            l.durationMinutes,
            l.studiedIso,
            l.createdAt,
          );
        }
        await db.runAsync('DELETE FROM review_logs_idx');
        for (const r of stampedState.reviewLogs) {
          await db.runAsync(
            'INSERT OR REPLACE INTO review_logs_idx (id, unit_id, step, reviewed_at) VALUES (?, ?, ?, ?)',
            r.id,
            r.unitId,
            r.step,
            r.reviewedAt,
          );
        }
        await db.runAsync('DELETE FROM test_errors_idx');
        for (const err of stampedState.testErrors) {
          await db.runAsync(
            'INSERT OR REPLACE INTO test_errors_idx (id, course, topic, status, created_at) VALUES (?, ?, ?, ?, ?)',
            err.id,
            err.course,
            err.topic,
            err.status,
            err.createdAt,
          );
        }
      });
    } catch {
      // Fallback JSON files below will still ensure persistence
    }
  }

  // 2. Atomic primary JSON & shadow auto-backup
  if (FileSystem.documentDirectory) {
    await writeJsonAtomic(STATE_URI, payload);
    try {
      await FileSystem.writeAsStringAsync(AUTO_BACKUP_URI, payload);
    } catch {
      // shadow backup is best effort
    }
  }

  return nowIso;
}

/**
 * Loads persisted state from the healthiest available source (SQLite WAL -> Primary JSON -> Auto Backup -> Legacy Backup).
 */
export async function loadStateDurably(): Promise<{
  parsed: Partial<PersistedState> & { version?: number };
  source: 'sqlite' | 'json' | 'auto_backup' | 'manual_backup' | 'fresh';
  raw?: string;
}> {
  // 1. Try SQLite WAL first (check v5, then v4 or legacy DB if present)
  if (SQLiteModule) {
    const candidateDbs = [DB_NAME, 'masir_balini_v4.db', 'masir_balini.db'];
    for (const dbName of candidateDbs) {
      try {
        const testDb = await SQLiteModule.openDatabaseAsync(dbName);
        const row = await testDb.getFirstAsync<{ value: string }>(
          'SELECT value FROM kv_store WHERE key = ?',
          'app_snapshot',
        );
        if (row?.value) {
          const parsed = JSON.parse(row.value) as Partial<PersistedState> & { version?: number };
          if (parsed && typeof parsed === 'object') {
            return { parsed, source: 'sqlite', raw: row.value };
          }
        }
      } catch {
        // try next db candidate
      }
    }
  }

  // 2. Try primary JSON, auto backup, manual backup, and legacy archive in priority order
  const candidates: Array<{ uri: string; source: 'json' | 'auto_backup' | 'manual_backup' }> = [
    { uri: STATE_URI, source: 'json' },
    { uri: AUTO_BACKUP_URI, source: 'auto_backup' },
    { uri: MANUAL_BACKUP_URI, source: 'manual_backup' },
    { uri: LEGACY_ARCHIVE_URI, source: 'manual_backup' },
  ];

  if (FileSystem.documentDirectory) {
    for (const candidate of candidates) {
      try {
        const info = await FileSystem.getInfoAsync(candidate.uri);
        if (info.exists) {
          const raw = await FileSystem.readAsStringAsync(candidate.uri);
          const parsed = JSON.parse(raw) as Partial<PersistedState> & { version?: number };
          if (parsed && typeof parsed === 'object') {
            return { parsed, source: candidate.source, raw };
          }
        }
      } catch {
        // try next backup layer
      }
    }
  }

  return { parsed: {}, source: 'fresh' };
}

/**
 * Copies picked/captured photo or recorded audio into permanent internal app storage so OS temp cleanup never deletes it.
 */
export async function copyMediaToPermanentStore(
  tempUri: string,
  kind: 'image' | 'audio',
): Promise<string> {
  if (!FileSystem.documentDirectory) return tempUri;
  try {
    const dirInfo = await FileSystem.getInfoAsync(MEDIA_DIR_URI);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(MEDIA_DIR_URI, { intermediates: true });
    }
    const extMatch = tempUri.split('.').pop()?.split('?')[0];
    const ext = extMatch && extMatch.length <= 5 ? extMatch : kind === 'image' ? 'jpg' : 'm4a';
    const dest = `${MEDIA_DIR_URI}${kind}-${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`;
    await FileSystem.copyAsync({ from: tempUri, to: dest });
    return dest;
  } catch {
    return tempUri;
  }
}

export async function getStorageDiagnostics(): Promise<{
  sqliteActive: boolean;
  jsonExists: boolean;
  autoBackupExists: boolean;
}> {
  const db = await getDb();
  let jsonExists = false;
  let autoBackupExists = false;
  if (FileSystem.documentDirectory) {
    try {
      jsonExists = (await FileSystem.getInfoAsync(STATE_URI)).exists;
      autoBackupExists = (await FileSystem.getInfoAsync(AUTO_BACKUP_URI)).exists;
    } catch {
      // ignore
    }
  }
  return {
    sqliteActive: Boolean(db),
    jsonExists,
    autoBackupExists,
  };
}

type Tables = Record<string, Record<string, unknown>[]>;

export const BACKUP_VERSION = 3;

export const buildBackup = (tables: Tables, exportedAt = new Date().toISOString()) =>
  JSON.stringify({ app: 'myfinances', version: BACKUP_VERSION, exportedAt, tables });

// 'myfinances' marker kept from the old name so every existing backup still restores
/** Validate before anything is deleted: only a spendcalm backup with table arrays passes. */
export function parseBackup(text: string): { ok: true; tables: Tables } | { ok: false; reason: string } {
  let o: any;
  try { o = JSON.parse(text); } catch { return { ok: false, reason: "This file isn't a spendcalm backup." }; }
  if (o?.app !== 'myfinances' || typeof o.version !== 'number') return { ok: false, reason: "This file isn't a spendcalm backup." };
  if (o.version > BACKUP_VERSION) return { ok: false, reason: 'This backup comes from a newer version of the app.' };
  if (!o.tables || typeof o.tables !== 'object' || !Object.values(o.tables).every(Array.isArray) || !Array.isArray(o.tables.accounts))
    return { ok: false, reason: 'This backup looks damaged.' };
  return { ok: true, tables: o.tables };
}

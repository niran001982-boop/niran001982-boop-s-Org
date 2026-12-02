import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Job, Member } from '../types/lensong';

export const SUPABASE_CFG_KEY = 'lensong_supabase_cfg';

export const TRUCKLINK_USERS_ALTER_SQL = `ALTER TABLE trucklink_users
ADD COLUMN IF NOT EXISTS vehicle_type TEXT,
ADD COLUMN IF NOT EXISTS vehicle_detail TEXT,
ADD COLUMN IF NOT EXISTS truck_width NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS truck_length NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS truck_height NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS max_weight_ton NUMERIC(6,2);`;

export const TRUCKLINK_JOBS_ALTER_SQL = `ALTER TABLE trucklink_jobs
ADD COLUMN IF NOT EXISTS req_vehicle_type TEXT,
ADD COLUMN IF NOT EXISTS req_vehicle_detail TEXT,
ADD COLUMN IF NOT EXISTS req_min_width NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS req_min_length NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS req_min_height NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS cargo_weight_ton NUMERIC(6,2);`;

export interface SupabaseConfig {
  url: string;
  key: string;
}

export function loadSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { url: parsed.url || '', key: parsed.key || '' };
    }
  } catch {
    // ignore
  }
  return { url: '', key: '' };
}

export function saveSupabaseConfig(cfg: SupabaseConfig) {
  try {
    if (!cfg.url || !cfg.key) {
      localStorage.removeItem(SUPABASE_CFG_KEY);
    } else {
      localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore
  }
}

export function createSupabaseConnection(cfg: SupabaseConfig): SupabaseClient | null {
  if (!cfg.url || !cfg.key) return null;
  try {
    return createClient(cfg.url, cfg.key);
  } catch {
    return null;
  }
}

function toNullableNumeric(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const n = Number(val);
  return n > 0 ? Number(n.toFixed(2)) : null;
}

export async function syncMemberToSupabase(
  client: SupabaseClient | null,
  member: Member
): Promise<{ ok: boolean; error?: string }> {
  if (!client) return { ok: false, error: 'ไม่ได้เชื่อมต่อ Supabase' };
  try {
    const row = {
      id: member.id,
      role: member.role,
      name: member.name,
      phone: member.phone || null,
      tax_id: member.taxId || null,
      truck_plate: member.truckPlate || null,
      vehicle_type: member.vehicleType || null,
      vehicle_detail: member.vehicleDetail || null,
      truck_width: toNullableNumeric(member.truckWidth),
      truck_length: toNullableNumeric(member.truckLength),
      truck_height: toNullableNumeric(member.truckHeight),
      max_weight_ton: toNullableNumeric(member.maxWeightTon),
      tax_verified: Boolean(member.taxVerified),
      updated_at: new Date().toISOString(),
    };
    const { error } = await client
      .from('trucklink_users')
      .upsert(row, { onConflict: 'id' });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase sync error',
    };
  }
}

export async function syncJobsToSupabase(
  client: SupabaseClient | null,
  jobs: Job[]
): Promise<{ ok: boolean; error?: string }> {
  if (!client || jobs.length === 0) return { ok: false };
  try {
    const rows = jobs.map((j) => ({
      id: j.id,
      req_vehicle_type: j.reqVehicleType || j.truckType || null,
      req_vehicle_detail: j.reqVehicleDetail || null,
      req_min_width: toNullableNumeric(j.reqMinWidth),
      req_min_length: toNullableNumeric(j.reqMinLength),
      req_min_height: toNullableNumeric(j.reqMinHeight),
      cargo_weight_ton: toNullableNumeric(j.cargoWeightTon),
      payload: j,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await client
      .from('trucklink_jobs')
      .upsert(rows, { onConflict: 'id' });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase jobs sync error',
    };
  }
}

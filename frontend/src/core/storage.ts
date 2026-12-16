import {
  getDraftStorageKey,
  getSavedFlowsStorageKey,
  isValidSavedFlowEntry,
  MAX_SAVED_FLOWS,
} from '../domain/persistence';
import type { SavedFlowEntry, SerializedFlowData } from '../types/flow';

function extractStorageErrorMessage(err: unknown): string {
  return err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
    ? (err as { message: string }).message
    : 'localStorage save failed';
}

/**
 * Saves an auto-draft flow payload to browser localStorage.
 */
export function saveDraftToStorage(
  projectId: number | string,
  userId: number | string,
  payload: SerializedFlowData,
): { ok: boolean; error?: string } {
  try {
    const key = getDraftStorageKey(projectId, userId);
    window.localStorage.setItem(key, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: extractStorageErrorMessage(err),
    };
  }
}

/**
 * Loads the raw auto-draft JSON string from browser localStorage.
 */
export function loadDraftFromStorage(
  projectId: number | string,
  userId: number | string,
): string | null {
  try {
    const key = getDraftStorageKey(projectId, userId);
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Removes the auto-draft entry from browser localStorage.
 */
export function clearDraftFromStorage(
  projectId: number | string,
  userId: number | string,
): void {
  try {
    const key = getDraftStorageKey(projectId, userId);
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads saved flow entries for the given project and user from localStorage.
 */
export function loadSavedFlowsFromStorage(
  projectId: number | string,
  userId: number | string,
): SavedFlowEntry[] {
  try {
    const key = getSavedFlowsStorageKey(projectId, userId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidSavedFlowEntry).slice(0, MAX_SAVED_FLOWS);
  } catch {
    return [];
  }
}

/**
 * Persists up to MAX_SAVED_FLOWS saved flow entries for the given project and user.
 */
export function saveSavedFlowsToStorage(
  projectId: number | string,
  userId: number | string,
  entries: SavedFlowEntry[],
): { ok: boolean; error?: string } {
  try {
    const key = getSavedFlowsStorageKey(projectId, userId);
    const normalized = entries.slice(0, MAX_SAVED_FLOWS);
    window.localStorage.setItem(key, JSON.stringify(normalized));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: extractStorageErrorMessage(err),
    };
  }
}

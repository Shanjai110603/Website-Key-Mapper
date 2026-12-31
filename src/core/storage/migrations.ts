import {
  StorageState,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_UNIVERSAL_PROFILE
} from '@/types/storage';
import { logger } from '../diagnostics/logger';

export interface MigrationResult {
  migratedState: StorageState;
  migratedFromVersion: number;
  migratedToVersion: number;
  changesApplied: string[];
}

export function migrateStorageState(raw: any): MigrationResult {
  const changes: string[] = [];
  const rawVersion = typeof raw?.schemaVersion === 'number' ? raw.schemaVersion : 0;

  // Initialize base empty structure if raw is not an object
  const state: any = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? { ...raw } : {};

  // Version 0 -> 1 migration: Ensure baseline profiles, mappings, preferences
  if (rawVersion < 1) {
    changes.push('Migrated from pre-v1 to v1 base schema');

    if (!Array.isArray(state.profiles)) {
      state.profiles = [DEFAULT_UNIVERSAL_PROFILE];
      changes.push('Initialized default universal profile');
    } else {
      // Ensure universal profile exists
      const hasUniversal = state.profiles.some((p: any) => p.scope === 'universal' || p.id === DEFAULT_UNIVERSAL_PROFILE.id);
      if (!hasUniversal) {
        state.profiles.unshift(DEFAULT_UNIVERSAL_PROFILE);
        changes.push('Added missing universal profile');
      }
    }

    if (!Array.isArray(state.mappings)) {
      state.mappings = [];
      changes.push('Initialized empty mappings array');
    } else {
      // Sanitize each mapping and purge any that target extension UI
      const validMappings = state.mappings.filter((m: any) => {
        const sel = m.targetLocator?.primarySelector || '';
        return !sel.includes('assign-key-') && !sel.includes('ak-');
      });

      if (validMappings.length < state.mappings.length) {
        changes.push(`Purged ${state.mappings.length - validMappings.length} invalid extension UI mappings`);
      }

      state.mappings = validMappings.map((m: any, index: number) => {
        return {
          id: m.id || `migrated-${Date.now()}-${index}`,
          profileId: m.profileId || DEFAULT_UNIVERSAL_PROFILE.id,
          name: m.name || `Mapping ${index + 1}`,
          description: m.description || '',
          enabled: m.enabled !== false,
          shortcut: m.shortcut,
          targetLocator: m.targetLocator,
          action: m.action || { type: 'click', clickCount: 1, waitForNavigation: false },
          button: m.button,
          requiresConfirmation: Boolean(m.requiresConfirmation),
          highImpactWarning: m.highImpactWarning || '',
          createdAt: m.createdAt || Date.now(),
          updatedAt: m.updatedAt || Date.now(),
          testStatus: m.testStatus || 'untested'
        };
      });
    }

    if (!state.preferences || typeof state.preferences !== 'object') {
      state.preferences = {
        theme: 'system',
        toolbarEnabled: true,
        toolbarPosition: 'bottom-right',
        toolbarCollapsed: false,
        confirmHighImpact: true,
        enableDiagnostics: true,
        disabledDomains: []
      };
      changes.push('Initialized default user preferences');
    }

    if (!Array.isArray(state.diagnostics)) {
      state.diagnostics = [];
    }

    state.schemaVersion = 1;
  }

  // Future migrations (e.g. v1 -> v2) would chain here sequentially

  logger.info('storage', `Schema migration completed`, {
    from: rawVersion,
    to: CURRENT_SCHEMA_VERSION,
    changes
  });

  return {
    migratedState: state as StorageState,
    migratedFromVersion: rawVersion,
    migratedToVersion: CURRENT_SCHEMA_VERSION,
    changesApplied: changes
  };
}

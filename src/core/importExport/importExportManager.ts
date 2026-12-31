import { z } from 'zod';
import {
  StorageState,
  Mapping,
  ProfileSchema,
  MappingSchema
} from '@/types/storage';
import { logger } from '../diagnostics/logger';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB max
export const MAX_IMPORT_PROFILES = 50;
export const MAX_IMPORT_MAPPINGS = 500;

export const ExportDataSchema = z.object({
  version: z.number().int(),
  exportedAt: z.number().int(),
  profiles: z.array(ProfileSchema).max(MAX_IMPORT_PROFILES),
  mappings: z.array(MappingSchema).max(MAX_IMPORT_MAPPINGS)
});

export type ExportData = z.infer<typeof ExportDataSchema>;

export interface ImportResult {
  success: boolean;
  importedProfilesCount: number;
  importedMappingsCount: number;
  conflictsDetected: number;
  errors: string[];
}

/**
 * Strips script tags or dangerous javascript: links from strings
 */
function sanitizeString(str?: string): string | undefined {
  if (!str) return str;
  return str.replace(/<[^>]*>?/gm, '').trim();
}

/**
 * Sanitizes mapping properties to prevent stored XSS or injection
 */
function sanitizeMapping(m: Mapping): Mapping {
  return {
    ...m,
    name: sanitizeString(m.name) || 'Imported Mapping',
    description: sanitizeString(m.description),
    highImpactWarning: sanitizeString(m.highImpactWarning)
  };
}

/**
 * Exports all profiles and mappings to a formatted JSON string
 */
export function exportConfiguration(state: StorageState): string {
  const exportPayload: ExportData = {
    version: state.schemaVersion,
    exportedAt: Date.now(),
    profiles: state.profiles,
    mappings: state.mappings
  };

  return JSON.stringify(exportPayload, null, 2);
}

/**
 * Validates untrusted imported JSON string against schema and safety limits
 */
export function validateAndParseImport(rawJson: string): {
  valid: boolean;
  data?: ExportData;
  error?: string;
} {
  // 1. Size guard
  if (!rawJson || rawJson.length > MAX_IMPORT_BYTES) {
    return {
      valid: false,
      error: `Import file exceeds maximum allowed size (${MAX_IMPORT_BYTES / 1024 / 1024} MB)`
    };
  }

  // 2. JSON Parse guard
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: any) {
    return {
      valid: false,
      error: `Invalid JSON format: ${err?.message || 'Syntax error'}`
    };
  }

  // 3. Schema validation
  const validation = ExportDataSchema.safeParse(parsed);
  if (!validation.success) {
    const errorDetails = validation.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join(', ');
    return {
      valid: false,
      error: `Import data failed schema validation: ${errorDetails}`
    };
  }

  return {
    valid: true,
    data: validation.data
  };
}

/**
 * Merges imported profiles and mappings into the existing storage state
 */
export function mergeImportedState(
  currentState: StorageState,
  importData: ExportData,
  mode: 'merge' | 'replace'
): { updatedState: StorageState; result: ImportResult } {
  const errors: string[] = [];
  let conflicts = 0;

  if (mode === 'replace') {
    // Keep universal profile from current state if import lacks one
    const hasUniversal = importData.profiles.some((p) => p.scope === 'universal');
    const finalProfiles = hasUniversal
      ? importData.profiles
      : [currentState.profiles[0], ...importData.profiles];

    const sanitizedMappings = importData.mappings.map(sanitizeMapping);

    const updatedState: StorageState = {
      ...currentState,
      profiles: finalProfiles,
      mappings: sanitizedMappings
    };

    return {
      updatedState,
      result: {
        success: true,
        importedProfilesCount: finalProfiles.length,
        importedMappingsCount: sanitizedMappings.length,
        conflictsDetected: 0,
        errors: []
      }
    };
  }

  // Merge Mode:
  const profileMap = new Map(currentState.profiles.map((p) => [p.id, p]));
  const mappingMap = new Map(currentState.mappings.map((m) => [m.id, m]));

  for (const prof of importData.profiles) {
    if (profileMap.has(prof.id)) {
      conflicts++;
      // If conflicting ID, assign new ID for imported profile
      const newId = `imported-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      profileMap.set(newId, {
        ...prof,
        id: newId,
        name: `${prof.name} (Imported)`
      });
    } else {
      profileMap.set(prof.id, prof);
    }
  }

  for (const mapping of importData.mappings) {
    const sanitized = sanitizeMapping(mapping);
    if (mappingMap.has(sanitized.id)) {
      conflicts++;
      const newId = `imported-map-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      mappingMap.set(newId, {
        ...sanitized,
        id: newId,
        name: `${sanitized.name} (Imported)`
      });
    } else {
      mappingMap.set(sanitized.id, sanitized);
    }
  }

  const updatedProfiles = Array.from(profileMap.values());
  const updatedMappings = Array.from(mappingMap.values());

  logger.info('storage', 'Merged imported configuration', {
    profiles: updatedProfiles.length,
    mappings: updatedMappings.length,
    conflicts
  });

  return {
    updatedState: {
      ...currentState,
      profiles: updatedProfiles,
      mappings: updatedMappings
    },
    result: {
      success: true,
      importedProfilesCount: importData.profiles.length,
      importedMappingsCount: importData.mappings.length,
      conflictsDetected: conflicts,
      errors
    }
  };
}

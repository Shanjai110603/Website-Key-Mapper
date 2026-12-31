import { describe, it, expect } from 'vitest';
import {
  exportConfiguration,
  validateAndParseImport,
  mergeImportedState,
  MAX_IMPORT_BYTES
} from '@/core/importExport/importExportManager';
import { StorageState, DEFAULT_UNIVERSAL_PROFILE } from '@/types/storage';

describe('Import & Export Engine', () => {
  const sampleState: StorageState = {
    schemaVersion: 1,
    profiles: [DEFAULT_UNIVERSAL_PROFILE],
    mappings: [
      {
        id: 'map-100',
        profileId: DEFAULT_UNIVERSAL_PROFILE.id,
        name: 'Test Shortcut',
        enabled: true,
        action: { type: 'click', clickCount: 1, waitForNavigation: false },
        requiresConfirmation: false,
        createdAt: 1000,
        updatedAt: 1000,
        testStatus: 'verified'
      }
    ],
    preferences: {
      theme: 'system',
      toolbarEnabled: true,
      toolbarPosition: 'bottom-right',
      toolbarCollapsed: false,
      confirmHighImpact: true,
      enableDiagnostics: true,
      disabledDomains: []
    },
    diagnostics: []
  };

  it('exports configuration to valid JSON', () => {
    const jsonStr = exportConfiguration(sampleState);
    expect(jsonStr).toContain('Test Shortcut');

    const parsed = JSON.parse(jsonStr);
    expect(parsed.version).toBe(1);
    expect(parsed.profiles.length).toBe(1);
    expect(parsed.mappings.length).toBe(1);
  });

  it('rejects files larger than size limit', () => {
    const largeStr = 'a'.repeat(MAX_IMPORT_BYTES + 10);
    const result = validateAndParseImport(largeStr);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('exceeds maximum allowed size');
  });

  it('rejects malformed or invalid JSON', () => {
    const result = validateAndParseImport('{ malformed json ');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid JSON format');
  });

  it('validates and parses valid exported JSON', () => {
    const validJson = exportConfiguration(sampleState);
    const result = validateAndParseImport(validJson);
    expect(result.valid).toBe(true);
    expect(result.data?.mappings.length).toBe(1);
  });

  it('merges imported data without duplicate ID collision', () => {
    const validJson = exportConfiguration(sampleState);
    const parsed = validateAndParseImport(validJson).data!;

    const { updatedState, result } = mergeImportedState(sampleState, parsed, 'merge');
    expect(result.success).toBe(true);
    expect(result.conflictsDetected).toBeGreaterThan(0); // map-100 conflicted and got a fresh id
    expect(updatedState.mappings.length).toBe(2);
  });

  it('sanitizes malicious script tags from imported mappings', () => {
    const maliciousJson = JSON.stringify({
      version: 1,
      exportedAt: Date.now(),
      profiles: [DEFAULT_UNIVERSAL_PROFILE],
      mappings: [
        {
          id: 'map-evil',
          profileId: DEFAULT_UNIVERSAL_PROFILE.id,
          name: '<script>alert(1)</script>Safe Name',
          enabled: true,
          action: { type: 'click', clickCount: 1, waitForNavigation: false },
          createdAt: 1000,
          updatedAt: 1000,
          testStatus: 'untested'
        }
      ]
    });

    const parsed = validateAndParseImport(maliciousJson).data!;
    const { updatedState } = mergeImportedState(sampleState, parsed, 'merge');

    const importedMapping = updatedState.mappings.find((m) => m.name.includes('Safe Name'));
    expect(importedMapping?.name).not.toContain('<script>');
  });
});

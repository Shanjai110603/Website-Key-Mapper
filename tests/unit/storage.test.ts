import { describe, it, expect, beforeEach } from 'vitest';
import { StorageRepository } from '@/core/storage/storageRepo';
import { migrateStorageState } from '@/core/storage/migrations';
import { DEFAULT_UNIVERSAL_PROFILE, Profile, Mapping } from '@/types/storage';

describe('Storage Repository & Migrations', () => {
  let repo: StorageRepository;

  beforeEach(() => {
    (globalThis as any).__resetMockStorage();
    repo = new StorageRepository();
  });

  it('initializes clean default state with universal profile', async () => {
    const state = await repo.initialize();
    expect(state.schemaVersion).toBe(1);
    expect(state.profiles.length).toBe(1);
    expect(state.profiles[0].id).toBe(DEFAULT_UNIVERSAL_PROFILE.id);
    expect(state.mappings).toEqual([]);
    expect(state.preferences.theme).toBe('system');
  });

  it('migrates legacy pre-v1 raw state properly', () => {
    const legacy = {
      mappings: [
        {
          id: 'legacy-1',
          name: 'Old Mapping'
        }
      ]
    };

    const result = migrateStorageState(legacy);
    expect(result.migratedToVersion).toBe(1);
    expect(result.migratedState.profiles.length).toBeGreaterThan(0);
    expect(result.migratedState.mappings[0].id).toBe('legacy-1');
    expect(result.migratedState.mappings[0].enabled).toBe(true);
  });

  it('saves, retrieves, and deletes profiles', async () => {
    await repo.initialize();

    const newProfile: Profile = {
      id: 'profile-domain-1',
      name: 'Reddit',
      scope: 'domain',
      domain: 'reddit.com',
      enabled: true,
      priority: 1,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const saved = await repo.saveProfile(newProfile);
    expect(saved).toBe(true);

    const profiles = await repo.getProfiles();
    expect(profiles.some((p) => p.id === 'profile-domain-1')).toBe(true);

    const deleted = await repo.deleteProfile('profile-domain-1');
    expect(deleted).toBe(true);

    const profilesAfterDelete = await repo.getProfiles();
    expect(profilesAfterDelete.some((p) => p.id === 'profile-domain-1')).toBe(false);
  });

  it('refuses to delete the default universal profile', async () => {
    await repo.initialize();
    const result = await repo.deleteProfile(DEFAULT_UNIVERSAL_PROFILE.id);
    expect(result).toBe(false);
  });

  it('saves and filters mappings by profile', async () => {
    await repo.initialize();

    const mappingA: Mapping = {
      id: 'map-a',
      profileId: DEFAULT_UNIVERSAL_PROFILE.id,
      name: 'Global Play/Pause',
      enabled: true,
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: 100,
      updatedAt: 100,
      testStatus: 'untested'
    };

    const mappingB: Mapping = {
      id: 'map-b',
      profileId: 'custom-profile',
      name: 'Custom Action',
      enabled: true,
      action: { type: 'focus', selectText: false },
      requiresConfirmation: false,
      createdAt: 200,
      updatedAt: 200,
      testStatus: 'verified'
    };

    await repo.saveMapping(mappingA);
    await repo.saveMapping(mappingB);

    const all = await repo.getMappings();
    expect(all.length).toBe(2);

    const universalOnly = await repo.getMappings(DEFAULT_UNIVERSAL_PROFILE.id);
    expect(universalOnly.length).toBe(1);
    expect(universalOnly[0].id).toBe('map-a');
  });

  it('updates preferences incrementally', async () => {
    await repo.initialize();
    await repo.updatePreferences({ theme: 'dark', toolbarEnabled: false });

    const prefs = await repo.getPreferences();
    expect(prefs.theme).toBe('dark');
    expect(prefs.toolbarEnabled).toBe(false);
    expect(prefs.toolbarPosition).toBe('bottom-right'); // preserved default
  });
});

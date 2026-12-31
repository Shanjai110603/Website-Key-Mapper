import {
  StorageState,
  StorageStateSchema,
  Profile,
  Mapping,
  UserPreferences,
  DEFAULT_UNIVERSAL_PROFILE
} from '@/types/storage';
import { migrateStorageState } from './migrations';
import { logger } from '../diagnostics/logger';

const STORAGE_KEY = 'assign_key_browser_data';

export class StorageRepository {
  private cache: StorageState | null = null;
  private listeners: ((state: StorageState) => void)[] = [];
  private isInitialized = false;

  constructor() {
    this.initStorageListener();
  }

  private initStorageListener() {
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes[STORAGE_KEY]) {
          const newVal = changes[STORAGE_KEY].newValue;
          if (newVal) {
            try {
              const validated = StorageStateSchema.parse(newVal);
              this.cache = validated;
              this.notify(this.cache);
            } catch {
              // Ignore invalid storage event
            }
          }
        }
      });
    }
  }

  public async initialize(): Promise<StorageState> {
    if (this.isInitialized && this.cache) {
      return this.cache;
    }

    try {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) {
        // Fallback for tests or non-extension environments
        this.cache = {
          schemaVersion: 1,
          profiles: [DEFAULT_UNIVERSAL_PROFILE],
          mappings: [],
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
        this.isInitialized = true;
        return this.cache;
      }

      const raw = await chrome.storage.local.get(STORAGE_KEY);
      const rawData = raw[STORAGE_KEY];

      if (!rawData) {
        // Initialize clean state
        const initialState: StorageState = {
          schemaVersion: 1,
          profiles: [DEFAULT_UNIVERSAL_PROFILE],
          mappings: [],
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
        await chrome.storage.local.set({ [STORAGE_KEY]: initialState });
        this.cache = initialState;
        this.isInitialized = true;
        return this.cache;
      }

      // Migrate if needed
      const migrationResult = migrateStorageState(rawData);
      const parsed = StorageStateSchema.safeParse(migrationResult.migratedState);

      if (parsed.success) {
        this.cache = parsed.data;
        if (migrationResult.changesApplied.length > 0) {
          await chrome.storage.local.set({ [STORAGE_KEY]: this.cache });
        }
      } else {
        logger.error('storage', 'Schema validation failed after migration, recovering data', {
          issues: parsed.error.issues
        });
        // Best effort fallback
        this.cache = migrationResult.migratedState;
      }

      // Purge any stale invalid mappings targeting extension UI elements (e.g. #assign-key-modal-host)
      if (this.cache && Array.isArray(this.cache.mappings)) {
        const originalCount = this.cache.mappings.length;
        this.cache.mappings = this.cache.mappings.filter((m) => {
          const sel = m.targetLocator?.primarySelector || '';
          return !sel.includes('assign-key-') && !sel.includes('ak-');
        });
        if (this.cache.mappings.length !== originalCount) {
          logger.info('storage', `Purged ${originalCount - this.cache.mappings.length} invalid extension UI mapping(s)`);
          await chrome.storage.local.set({ [STORAGE_KEY]: this.cache });
        }
      }

      this.isInitialized = true;
      return this.cache;
    } catch (err: any) {
      logger.error('storage', 'Storage initialization error', { error: err?.message });
      const fallbackState: StorageState = {
        schemaVersion: 1,
        profiles: [DEFAULT_UNIVERSAL_PROFILE],
        mappings: [],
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
      this.cache = fallbackState;
      this.isInitialized = true;
      return fallbackState;
    }
  }

  public async getState(): Promise<StorageState> {
    if (!this.cache) {
      return this.initialize();
    }
    return this.cache;
  }

  public async saveState(newState: StorageState): Promise<boolean> {
    try {
      const validated = StorageStateSchema.parse(newState);
      this.cache = validated;

      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        await chrome.storage.local.set({ [STORAGE_KEY]: validated });
      }

      this.notify(this.cache);
      return true;
    } catch (err: any) {
      logger.error('storage', 'Failed to save storage state', { error: err?.message });
      return false;
    }
  }

  // --- Profiles CRUD ---

  public async getProfiles(): Promise<Profile[]> {
    const state = await this.getState();
    return state.profiles;
  }

  public async saveProfile(profile: Profile): Promise<boolean> {
    const state = await this.getState();
    const existingIndex = state.profiles.findIndex((p) => p.id === profile.id);
    const updatedProfiles = [...state.profiles];

    const updatedProfile: Profile = {
      ...profile,
      updatedAt: Date.now()
    };

    if (existingIndex >= 0) {
      updatedProfiles[existingIndex] = updatedProfile;
    } else {
      updatedProfiles.push(updatedProfile);
    }

    return this.saveState({
      ...state,
      profiles: updatedProfiles
    });
  }

  public async deleteProfile(profileId: string): Promise<boolean> {
    if (profileId === DEFAULT_UNIVERSAL_PROFILE.id) {
      logger.warn('storage', 'Cannot delete universal default profile');
      return false;
    }

    const state = await this.getState();
    const filteredProfiles = state.profiles.filter((p) => p.id !== profileId);
    // Cascade delete or reassign mappings for this profile
    const filteredMappings = state.mappings.filter((m) => m.profileId !== profileId);

    return this.saveState({
      ...state,
      profiles: filteredProfiles,
      mappings: filteredMappings
    });
  }

  // --- Mappings CRUD ---

  public async getMappings(profileId?: string): Promise<Mapping[]> {
    const state = await this.getState();
    if (!profileId) {
      return state.mappings;
    }
    return state.mappings.filter((m) => m.profileId === profileId);
  }

  public async saveMapping(mapping: Mapping): Promise<boolean> {
    const sel = mapping.targetLocator?.primarySelector || '';
    if (sel.includes('assign-key-') || sel.includes('ak-')) {
      logger.warn('storage', `Rejected saving mapping targeting extension UI: ${sel}`);
      return false;
    }

    const state = await this.getState();
    const existingIndex = state.mappings.findIndex((m) => m.id === mapping.id);
    const updatedMappings = [...state.mappings];

    const updatedMapping: Mapping = {
      ...mapping,
      updatedAt: Date.now()
    };

    if (existingIndex >= 0) {
      updatedMappings[existingIndex] = updatedMapping;
    } else {
      updatedMappings.push(updatedMapping);
    }

    return this.saveState({
      ...state,
      mappings: updatedMappings
    });
  }

  public async deleteMapping(mappingId: string): Promise<boolean> {
    const state = await this.getState();
    const filteredMappings = state.mappings.filter((m) => m.id !== mappingId);

    return this.saveState({
      ...state,
      mappings: filteredMappings
    });
  }

  public async toggleMapping(mappingId: string, enabled?: boolean): Promise<boolean> {
    const state = await this.getState();
    const mapping = state.mappings.find((m) => m.id === mappingId);
    if (!mapping) return false;

    const nextState = enabled !== undefined ? enabled : !mapping.enabled;
    return this.saveMapping({
      ...mapping,
      enabled: nextState
    });
  }

  // --- Preferences CRUD ---

  public async getPreferences(): Promise<UserPreferences> {
    const state = await this.getState();
    return state.preferences;
  }

  public async updatePreferences(partial: Partial<UserPreferences>): Promise<boolean> {
    const state = await this.getState();
    const updatedPreferences: UserPreferences = {
      ...state.preferences,
      ...partial
    };

    return this.saveState({
      ...state,
      preferences: updatedPreferences
    });
  }

  // --- Reset safeguards ---

  public async resetToDefaults(): Promise<boolean> {
    const freshState: StorageState = {
      schemaVersion: 1,
      profiles: [DEFAULT_UNIVERSAL_PROFILE],
      mappings: [],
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
    return this.saveState(freshState);
  }

  // --- Subscription ---

  public subscribe(listener: (state: StorageState) => void): () => void {
    this.listeners.push(listener);
    if (this.cache) {
      listener(this.cache);
    }
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(state: StorageState): void {
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch {
        // Ignore subscriber error
      }
    }
  }
}

export const storageRepo = new StorageRepository();

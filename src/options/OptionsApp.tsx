import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  Edit2,
  Copy,
  Download,
  Upload,
  Settings,
  Search,
  AlertTriangle,
  RotateCcw,
  Zap,
  Shield,
  Activity,
  FolderPlus
} from 'lucide-react';
import { storageRepo } from '@/core/storage/storageRepo';
import { detectConflicts } from '@/core/profiles/profileResolver';
import {
  exportConfiguration,
  validateAndParseImport,
  mergeImportedState
} from '@/core/importExport/importExportManager';
import {
  Profile,
  Mapping,
  UserPreferences,
  DEFAULT_UNIVERSAL_PROFILE,
  DiagnosticEntry
} from '@/types/storage';
import { ActionType } from '@/types/actions';
import { logger } from '@/core/diagnostics/logger';
import { Badge } from '@/components/Badge';
import { Toggle } from '@/components/Toggle';
import { ShortcutRecorder } from '@/components/ShortcutRecorder';

type Tab = 'mappings' | 'profiles' | 'importExport' | 'settings' | 'diagnostics';

export const OptionsApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('mappings');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({
    theme: 'system',
    toolbarEnabled: true,
    toolbarPosition: 'bottom-right',
    toolbarCollapsed: false,
    confirmHighImpact: true,
    enableDiagnostics: true,
    disabledDomains: []
  });
  const [diagnostics, setDiagnostics] = useState<DiagnosticEntry[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingMapping, setEditingMapping] = useState<Mapping | null>(null);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Import state
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  useEffect(() => {
    loadData();
    const unsubscribe = storageRepo.subscribe((state) => {
      setProfiles(state.profiles);
      setMappings(state.mappings);
      setPreferences(state.preferences);
    });
    const unsubDiag = logger.subscribe((entries) => {
      setDiagnostics(entries);
    });
    return () => {
      unsubscribe();
      unsubDiag();
    };
  }, []);

  const loadData = async () => {
    const state = await storageRepo.initialize();
    setProfiles(state.profiles);
    setMappings(state.mappings);
    setPreferences(state.preferences);
    setDiagnostics(logger.getEntries());

    // Apply theme
    document.documentElement.setAttribute('data-theme', state.preferences.theme);
  };

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  // Profile actions
  const handleSaveProfile = async (profile: Profile) => {
    await storageRepo.saveProfile(profile);
    setEditingProfile(null);
    showNotification(`Profile "${profile.name}" saved!`);
  };

  const handleDeleteProfile = async (id: string) => {
    if (confirm('Are you sure you want to delete this profile? Associated mappings will also be removed.')) {
      const deleted = await storageRepo.deleteProfile(id);
      if (deleted) {
        showNotification('Profile deleted.');
        if (selectedProfileId === id) setSelectedProfileId('all');
      } else {
        showNotification('Cannot delete default universal profile.', 'error');
      }
    }
  };

  // Mapping actions
  const handleSaveMapping = async (mapping: Mapping) => {
    await storageRepo.saveMapping(mapping);
    setEditingMapping(null);
    showNotification(`Mapping "${mapping.name}" saved!`);
  };

  const handleDeleteMapping = async (id: string) => {
    if (confirm('Delete this mapping?')) {
      await storageRepo.deleteMapping(id);
      showNotification('Mapping deleted.');
    }
  };

  const handleDuplicateMapping = async (mapping: Mapping) => {
    const duplicated: Mapping = {
      ...mapping,
      id: `map-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: `${mapping.name} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await storageRepo.saveMapping(duplicated);
    showNotification(`Duplicated "${mapping.name}".`);
  };

  const handleToggleMapping = async (id: string, enabled: boolean) => {
    await storageRepo.toggleMapping(id, enabled);
  };

  // Import / Export
  const handleExport = async () => {
    const state = await storageRepo.getState();
    const jsonStr = exportConfiguration(state);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assign-key-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification('Configuration exported successfully.');
  };

  const handleImport = async () => {
    const validation = validateAndParseImport(importJsonText);
    if (!validation.valid || !validation.data) {
      showNotification(validation.error || 'Invalid configuration JSON.', 'error');
      return;
    }

    const state = await storageRepo.getState();
    const { updatedState, result } = mergeImportedState(state, validation.data, importMode);
    await storageRepo.saveState(updatedState);
    setImportJsonText('');
    showNotification(`Imported ${result.importedProfilesCount} profile(s) and ${result.importedMappingsCount} mapping(s)!`);
  };

  // Preferences
  const handleUpdatePreferences = async (partial: Partial<UserPreferences>) => {
    await storageRepo.updatePreferences(partial);
    if (partial.theme) {
      document.documentElement.setAttribute('data-theme', partial.theme);
    }
    showNotification('Preferences updated.');
  };

  // Conflicts
  const conflicts = detectConflicts(profiles, mappings);

  // Filtered mappings
  const filteredMappings = mappings.filter((m) => {
    if (selectedProfileId !== 'all' && m.profileId !== selectedProfileId) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = m.name.toLowerCase().includes(q);
      const matchDesc = m.description?.toLowerCase().includes(q);
      const matchKey = m.shortcut?.normalizedString.toLowerCase().includes(q);
      const matchSelector = m.targetLocator?.primarySelector.toLowerCase().includes(q);
      return matchName || matchDesc || matchKey || matchSelector;
    }
    return true;
  });

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)'
      }}
    >
      {/* Sidebar Navigation */}
      <aside
        style={{
          width: '260px',
          borderRight: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          padding: '24px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.4)'
            }}
          >
            <Zap size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.0625rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Assign Key</h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Universal Web Shortcut Mapper</p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {[
            { id: 'mappings', label: 'Mappings & Buttons', icon: Zap, count: mappings.length },
            { id: 'profiles', label: 'Profiles', icon: Layers, count: profiles.length },
            { id: 'importExport', label: 'Backup & Restore', icon: Download },
            { id: 'settings', label: 'Preferences', icon: Settings },
            { id: 'diagnostics', label: 'Diagnostics Log', icon: Activity, count: diagnostics.length }
          ].map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as Tab)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  backgroundColor: isSelected ? 'var(--primary-light)' : 'transparent',
                  color: isSelected ? 'var(--primary)' : 'var(--text-secondary)',
                  fontWeight: isSelected ? 700 : 500,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </div>
                {item.count !== undefined && (
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-full)',
                      backgroundColor: isSelected ? 'var(--primary)' : 'var(--bg-secondary)',
                      color: isSelected ? '#ffffff' : 'var(--text-muted)'
                    }}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Storage / Security Notice */}
        <div
          style={{
            marginTop: 'auto',
            padding: '12px',
            backgroundColor: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600 }}>
            <Shield size={14} /> Local-First Privacy
          </div>
          <span>Stored entirely on your device in chrome.storage.local. Zero tracking or remote network transmission.</span>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={{ flex: 1, padding: '32px 40px', overflowY: 'auto' }}>
        {/* Notification Toast */}
        {notification && (
          <div
            style={{
              position: 'fixed',
              top: '20px',
              right: '24px',
              zIndex: 9999,
              padding: '10px 18px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: notification.type === 'error' ? 'var(--danger-bg)' : 'var(--primary-light)',
              color: notification.type === 'error' ? 'var(--danger)' : 'var(--primary)',
              border: `1px solid ${notification.type === 'error' ? 'var(--danger-border)' : 'var(--primary-border)'}`,
              boxShadow: 'var(--shadow-lg)',
              fontWeight: 600,
              fontSize: '0.875rem'
            }}
          >
            {notification.message}
          </div>
        )}

        {/* TAB 1: MAPPINGS */}
        {activeTab === 'mappings' && (
          <div>
            {/* Header with Search and Create button */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Mappings & Shortcuts</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Manage custom shortcuts, buttons, and visual element bindings across your websites.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingMapping({
                    id: `map-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    profileId: selectedProfileId !== 'all' ? selectedProfileId : DEFAULT_UNIVERSAL_PROFILE.id,
                    name: 'New Shortcut Action',
                    description: '',
                    enabled: true,
                    action: { type: 'click', clickCount: 1, waitForNavigation: false },
                    requiresConfirmation: false,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                    testStatus: 'untested'
                  });
                }}
                style={{
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 18px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-md)'
                }}
              >
                <Plus size={16} /> Create Mapping
              </button>
            </div>

            {/* Conflict Warning Banner if conflicts detected */}
            {conflicts.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--warning-bg)',
                  border: '1px solid var(--warning-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 18px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <AlertTriangle size={20} style={{ color: 'var(--warning)', flexShrink: 0 }} />
                <div style={{ fontSize: '0.8125rem' }}>
                  <strong style={{ color: 'var(--warning)' }}>Shortcut Overlap Detected</strong>
                  <p style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {conflicts.length} shortcut combination(s) are shared across profiles. Page-specific profiles will take precedence over domain-specific and universal profiles.
                  </p>
                </div>
              </div>
            )}

            {/* Filter and Search Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '20px'
              }}
            >
              {/* Profile Filter */}
              <select
                value={selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'var(--bg-surface)',
                  fontSize: '0.875rem',
                  fontWeight: 500
                }}
              >
                <option value="all">All Profiles ({mappings.length})</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.scope})
                  </option>
                ))}
              </select>

              {/* Search Bar */}
              <div style={{ flex: 1, position: 'relative' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)'
                  }}
                />
                <input
                  type="text"
                  placeholder="Search by name, key, selector, or description..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 14px 8px 36px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-surface)',
                    fontSize: '0.875rem'
                  }}
                />
              </div>
            </div>

            {/* Mapping Table */}
            {filteredMappings.length === 0 ? (
              <div
                style={{
                  padding: '48px 24px',
                  textAlign: 'center',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px dashed var(--border-medium)',
                  color: 'var(--text-muted)'
                }}
              >
                <Zap size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '6px' }}>No Mappings Found</h3>
                <p style={{ fontSize: '0.875rem' }}>Create a new mapping or switch the selected profile filter.</p>
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px solid var(--border-subtle)',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Status</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Name</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Shortcut</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Action</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Target Locator</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>Profile</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMappings.map((m) => {
                      const profile = profiles.find((p) => p.id === m.profileId);
                      return (
                        <tr
                          key={m.id}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            transition: 'background-color 0.15s ease'
                          }}
                        >
                          <td style={{ padding: '12px 16px' }}>
                            <Toggle
                              checked={m.enabled}
                              onChange={(val) => handleToggleMapping(m.id, val)}
                            />
                          </td>
                          <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                            {m.name}
                            {m.description && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                {m.description}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            {m.shortcut?.normalizedString ? (
                              <span className="kbd-badge">{m.shortcut.normalizedString}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Button only</span>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <Badge variant="primary">{m.action.type}</Badge>
                          </td>
                          <td style={{ padding: '12px 16px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {m.targetLocator ? (
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }} title={m.targetLocator.primarySelector}>
                                {m.targetLocator.primarySelector}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Page Level</span>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <Badge variant={profile?.scope === 'pagePattern' ? 'warning' : profile?.scope === 'domain' ? 'primary' : 'neutral'}>
                              {profile?.name || 'Unknown'}
                            </Badge>
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                onClick={() => setEditingMapping(m)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer',
                                  padding: '4px'
                                }}
                                title="Edit Mapping"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                onClick={() => handleDuplicateMapping(m)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer',
                                  padding: '4px'
                                }}
                                title="Duplicate Mapping"
                              >
                                <Copy size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteMapping(m.id)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--danger)',
                                  cursor: 'pointer',
                                  padding: '4px'
                                }}
                                title="Delete Mapping"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PROFILES */}
        {activeTab === 'profiles' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Profile Hierarchy</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Profiles define where shortcuts apply. Precedence: Page Pattern &gt; Domain &gt; Universal.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingProfile({
                    id: `profile-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    name: 'New Domain Profile',
                    scope: 'domain',
                    domain: 'example.com',
                    enabled: true,
                    priority: 1,
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                  });
                }}
                style={{
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 18px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-md)'
                }}
              >
                <FolderPlus size={16} /> Add Profile
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
              {profiles.map((p) => {
                const isUniversal = p.scope === 'universal' || p.id === DEFAULT_UNIVERSAL_PROFILE.id;
                const mappingCount = mappings.filter((m) => m.profileId === p.id).length;
                return (
                  <div
                    key={p.id}
                    className="glass-panel"
                    style={{
                      padding: '20px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '14px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <Badge variant={p.scope === 'pagePattern' ? 'warning' : p.scope === 'domain' ? 'primary' : 'neutral'}>
                          {p.scope.toUpperCase()}
                        </Badge>
                        <Toggle
                          checked={p.enabled}
                          onChange={(enabled) => handleSaveProfile({ ...p, enabled })}
                          disabled={isUniversal}
                        />
                      </div>
                      <h3 style={{ fontSize: '1.0625rem', fontWeight: 700 }}>{p.name}</h3>
                      <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {p.scope === 'domain' ? `Domain: ${p.domain}` : p.scope === 'pagePattern' ? `Pattern: ${p.pagePattern}` : 'Applies to all websites'}
                      </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {mappingCount} mapping(s)
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          onClick={() => setEditingProfile(p)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer'
                          }}
                          title="Edit Profile"
                        >
                          <Edit2 size={16} />
                        </button>
                        {!isUniversal && (
                          <button
                            onClick={() => handleDeleteProfile(p.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--danger)',
                              cursor: 'pointer'
                            }}
                            title="Delete Profile"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: IMPORT & EXPORT */}
        {activeTab === 'importExport' && (
          <div style={{ maxWidth: '720px' }}>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '8px' }}>Backup & Restore</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '24px' }}>
              Export your configurations to a JSON file or import previously exported settings. All imported data is strictly validated with Zod and sanitized to prevent code injection.
            </p>

            {/* Export Section */}
            <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, marginBottom: '8px' }}>Export Configuration</h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Download your profiles, keyboard shortcuts, custom buttons, and action definitions as a JSON backup.
              </p>
              <button
                onClick={handleExport}
                style={{
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 18px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer'
                }}
              >
                <Download size={16} /> Export JSON File
              </button>
            </div>

            {/* Import Section */}
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, marginBottom: '8px' }}>Import Configuration</h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
                Paste exported configuration JSON below.
              </p>

              <div style={{ display: 'flex', gap: '16px', marginBottom: '14px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8125rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="importMode"
                    value="merge"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  Merge with existing mappings
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8125rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  Replace all existing mappings
                </label>
              </div>

              <textarea
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='Paste valid JSON here (e.g. { "version": 1, "profiles": [...], "mappings": [...] })'
                rows={8}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.75rem',
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  marginBottom: '14px'
                }}
              />

              <button
                onClick={handleImport}
                disabled={!importJsonText.trim()}
                style={{
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 18px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: importJsonText.trim() ? 'pointer' : 'not-allowed',
                  opacity: importJsonText.trim() ? 1 : 0.6
                }}
              >
                <Upload size={16} /> Validate & Import
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <div style={{ maxWidth: '640px' }}>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '8px' }}>User Preferences</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '24px' }}>
              Configure appearance, floating toolbar defaults, and high-impact action safety checks.
            </p>

            <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Theme */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 600 }}>Theme</h4>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Choose light, dark, or follow system theme.</p>
                </div>
                <select
                  value={preferences.theme}
                  onChange={(e) => handleUpdatePreferences({ theme: e.target.value as any })}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                >
                  <option value="system">System Default</option>
                  <option value="light">Light Theme</option>
                  <option value="dark">Dark Theme</option>
                </select>
              </div>

              {/* Toolbar Enabled Globally */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 600 }}>Enable Floating Toolbar</h4>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Show floating button toolbar on supported pages.</p>
                </div>
                <Toggle
                  checked={preferences.toolbarEnabled}
                  onChange={(checked) => handleUpdatePreferences({ toolbarEnabled: checked })}
                />
              </div>

              {/* Toolbar Position */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 600 }}>Toolbar Default Position</h4>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Initial screen corner placement for the floating toolbar.</p>
                </div>
                <select
                  value={preferences.toolbarPosition}
                  onChange={(e) => handleUpdatePreferences({ toolbarPosition: e.target.value as any })}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </div>

              {/* Confirm High Impact */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 600 }}>High-Impact Action Confirmation</h4>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Always prompt confirmation before running actions flagged as high-impact.</p>
                </div>
                <Toggle
                  checked={preferences.confirmHighImpact}
                  onChange={(checked) => handleUpdatePreferences({ confirmHighImpact: checked })}
                />
              </div>

              {/* Reset to Factory Defaults */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                <button
                  onClick={async () => {
                    if (confirm('Are you sure you want to reset all profiles and mappings to defaults?')) {
                      await storageRepo.resetToDefaults();
                      showNotification('Reset to defaults.');
                    }
                  }}
                  style={{
                    backgroundColor: 'transparent',
                    color: 'var(--danger)',
                    border: '1px solid var(--danger-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '8px 14px',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <RotateCcw size={14} /> Reset All Data to Defaults
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: DIAGNOSTICS */}
        {activeTab === 'diagnostics' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Diagnostics & Error Log</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Live in-memory log capturing shortcut events, locator resolutions, and action executions for troubleshooting.
                </p>
              </div>
              <button
                onClick={() => {
                  logger.clear();
                  setDiagnostics([]);
                  showNotification('Diagnostics cleared.');
                }}
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: 'var(--radius-md)',
                  padding: '8px 14px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Clear Logs
              </button>
            </div>

            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '16px',
                maxHeight: '600px',
                overflowY: 'auto',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              {diagnostics.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px' }}>
                  No diagnostic events logged yet.
                </div>
              ) : (
                diagnostics.slice().reverse().map((d) => (
                  <div
                    key={d.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: d.level === 'error' ? 'var(--danger-bg)' : d.level === 'warn' ? 'var(--warning-bg)' : 'var(--bg-secondary)',
                      border: `1px solid ${d.level === 'error' ? 'var(--danger-border)' : d.level === 'warn' ? 'var(--warning-border)' : 'var(--border-subtle)'}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, color: d.level === 'error' ? 'var(--danger)' : d.level === 'warn' ? 'var(--warning)' : 'var(--primary)' }}>
                        [{d.level.toUpperCase()}] [{d.category}]
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {new Date(d.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div>{d.message}</div>
                    {d.details && (
                      <pre style={{ marginTop: '4px', opacity: 0.8, overflowX: 'auto' }}>
                        {JSON.stringify(d.details, null, 2)}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* EDIT MAPPING MODAL */}
      {editingMapping && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '600px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '28px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Edit Mapping</h3>
              <button
                onClick={() => setEditingMapping(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '18px' }}
              >
                ✕
              </button>
            </div>

            {/* Form Fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Name */}
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Mapping Name
                </label>
                <input
                  type="text"
                  value={editingMapping.name}
                  onChange={(e) => setEditingMapping({ ...editingMapping, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                />
              </div>

              {/* Profile Selector */}
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Target Profile
                </label>
                <select
                  value={editingMapping.profileId}
                  onChange={(e) => setEditingMapping({ ...editingMapping, profileId: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.scope})
                    </option>
                  ))}
                </select>
              </div>

              {/* Shortcut Recorder */}
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Keyboard Shortcut
                </label>
                <ShortcutRecorder
                  value={editingMapping.shortcut}
                  onChange={(sc) => setEditingMapping({ ...editingMapping, shortcut: sc })}
                  typingBehavior={editingMapping.shortcut?.typingBehavior || 'ignore'}
                  onTypingBehaviorChange={(tb) => {
                    if (editingMapping.shortcut) {
                      setEditingMapping({
                        ...editingMapping,
                        shortcut: { ...editingMapping.shortcut, typingBehavior: tb }
                      });
                    }
                  }}
                />
              </div>

              {/* Action Type */}
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Action Type
                </label>
                <select
                  value={editingMapping.action.type}
                  onChange={(e) => {
                    const newType = e.target.value as ActionType;
                    let newAction: any;
                    switch (newType) {
                      case 'click': newAction = { type: 'click', clickCount: 1, waitForNavigation: false }; break;
                      case 'focus': newAction = { type: 'focus', selectText: false }; break;
                      case 'scroll': newAction = { type: 'scroll', behavior: 'smooth', block: 'center', position: 'toElement' }; break;
                      case 'enterText': newAction = { type: 'enterText', text: '', mode: 'replace', submitOnEnter: false }; break;
                      case 'navigate': newAction = { type: 'navigate', url: 'https://', newTab: false }; break;
                      case 'toggle': newAction = { type: 'toggle', forceState: 'toggle' }; break;
                      case 'copySelection': newAction = { type: 'copySelection', fallbackFromTarget: true }; break;
                      case 'sequence': newAction = { type: 'sequence', steps: [{ id: 's1', action: { type: 'click', clickCount: 1, waitForNavigation: false }, delayMs: 100 }] }; break;
                    }
                    setEditingMapping({ ...editingMapping, action: newAction });
                  }}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                >
                  <option value="click">Click Element</option>
                  <option value="focus">Focus Element</option>
                  <option value="scroll">Scroll To Element / Page</option>
                  <option value="enterText">Enter Predefined Text</option>
                  <option value="toggle">Toggle Control / Checkbox</option>
                  <option value="copySelection">Copy Selected Text</option>
                  <option value="navigate">Navigate to URL</option>
                  <option value="sequence">Execute Action Sequence</option>
                </select>
              </div>

              {/* Enter text input if type is enterText */}
              {editingMapping.action.type === 'enterText' && (
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Text to Enter
                  </label>
                  <input
                    type="text"
                    value={editingMapping.action.text}
                    onChange={(e) => {
                      setEditingMapping({
                        ...editingMapping,
                        action: { ...editingMapping.action, text: e.target.value } as any
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      backgroundColor: 'var(--bg-secondary)'
                    }}
                  />
                </div>
              )}

              {/* Target Locator (for element-targeted actions) */}
              {editingMapping.action.type !== 'navigate' && (
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    CSS Target Locator
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. #submit-btn or button[data-testid='save']"
                    value={editingMapping.targetLocator?.primarySelector || ''}
                    onChange={(e) => {
                      const sel = e.target.value;
                      setEditingMapping({
                        ...editingMapping,
                        targetLocator: {
                          id: editingMapping.targetLocator?.id || `loc-${Date.now()}`,
                          primarySelector: sel,
                          fallbackSelectors: editingMapping.targetLocator?.fallbackSelectors || [],
                          strategy: 'css-path',
                          confidence: 'medium',
                          isAmbiguous: false,
                          expectedMatchCount: 1
                        }
                      });
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      backgroundColor: 'var(--bg-secondary)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.8125rem'
                    }}
                  />
                </div>
              )}

              {/* Custom Button Settings */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <h4 style={{ fontSize: '0.875rem', fontWeight: 700, marginBottom: '8px' }}>Custom Button (Toolbar & Popup)</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Button Label</label>
                    <input
                      type="text"
                      placeholder="e.g. Save, Next, Submit"
                      value={editingMapping.button?.label || ''}
                      onChange={(e) => {
                        const lbl = e.target.value;
                        setEditingMapping({
                          ...editingMapping,
                          button: {
                            enabled: true,
                            label: lbl,
                            icon: 'Zap',
                            color: editingMapping.button?.color || 'default',
                            placement: editingMapping.button?.placement || 'both',
                            order: editingMapping.button?.order || 0
                          }
                        });
                      }}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: 'var(--bg-secondary)',
                        fontSize: '0.8125rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Placement</label>
                    <select
                      value={editingMapping.button?.placement || 'both'}
                      onChange={(e) => {
                        if (editingMapping.button) {
                          setEditingMapping({
                            ...editingMapping,
                            button: { ...editingMapping.button, placement: e.target.value as any }
                          });
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: 'var(--bg-secondary)',
                        fontSize: '0.8125rem'
                      }}
                    >
                      <option value="both">Toolbar & Popup</option>
                      <option value="toolbar">Toolbar Only</option>
                      <option value="popup">Popup Only</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* High impact confirmation */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <div>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>Require confirmation before execute</span>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Useful for delete, checkout, or irreversible actions.</p>
                </div>
                <Toggle
                  checked={editingMapping.requiresConfirmation}
                  onChange={(checked) => setEditingMapping({ ...editingMapping, requiresConfirmation: checked })}
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button
                onClick={() => setEditingMapping(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'transparent',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveMapping(editingMapping)}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                Save Mapping
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}
      {editingProfile && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '480px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Profile Configuration</h3>
              <button
                onClick={() => setEditingProfile(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '18px' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Profile Name
                </label>
                <input
                  type="text"
                  value={editingProfile.name}
                  onChange={(e) => setEditingProfile({ ...editingProfile, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Scope
                </label>
                <select
                  value={editingProfile.scope}
                  onChange={(e) => setEditingProfile({ ...editingProfile, scope: e.target.value as any })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: 'var(--bg-secondary)'
                  }}
                >
                  <option value="domain">Domain Specific (e.g. github.com)</option>
                  <option value="pagePattern">Page Pattern (e.g. github.com/*/pull/*)</option>
                  <option value="universal">Universal (All Websites)</option>
                </select>
              </div>

              {editingProfile.scope === 'domain' && (
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Domain
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. github.com or *.google.com"
                    value={editingProfile.domain || ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, domain: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      backgroundColor: 'var(--bg-secondary)'
                    }}
                  />
                </div>
              )}

              {editingProfile.scope === 'pagePattern' && (
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    URL Wildcard Pattern
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. github.com/*/pull/*"
                    value={editingProfile.pagePattern || ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, pagePattern: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      backgroundColor: 'var(--bg-secondary)'
                    }}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
              <button
                onClick={() => setEditingProfile(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'transparent',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveProfile(editingProfile)}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                Save Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  Crosshair,
  ExternalLink,
  Shield,
  ShieldCheck,
  Zap,
  Play,
  Settings,
  Sparkles,
  AlertCircle,
  Trash2
} from 'lucide-react';
import { storageRepo } from '@/core/storage/storageRepo';
import { resolveActiveMappingsForUrl } from '@/core/profiles/profileResolver';
import { permissionManager } from '@/core/permissions/permissionManager';
import { Mapping, UserPreferences } from '@/types/storage';
import { ExtensionMessageType } from '@/types/messages';
import { Toggle } from '@/components/Toggle';
import { Badge } from '@/components/Badge';

export const PopupApp: React.FC = () => {
  const [domain, setDomain] = useState<string>('');
  const [hasPermission, setHasPermission] = useState<boolean>(false);
  const [activeMappings, setActiveMappings] = useState<Mapping[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isRestrictedPage, setIsRestrictedPage] = useState<boolean>(false);

  useEffect(() => {
    loadContext();
  }, []);

  const loadContext = async () => {
    try {
      const state = await storageRepo.initialize();
      setPreferences(state.preferences);

      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.url) {
          // Check if restricted page (e.g. chrome:// or edge:// or chrome web store)
          if (
            activeTab.url.startsWith('chrome://') ||
            activeTab.url.startsWith('edge://') ||
            activeTab.url.startsWith('about:') ||
            activeTab.url.includes('chromewebstore.google.com')
          ) {
            setIsRestrictedPage(true);
            return;
          }

          try {
            const parsed = new URL(activeTab.url);
            setDomain(parsed.hostname);

            const perm = await permissionManager.hasHostPermission(parsed.hostname);
            setHasPermission(perm);

            const { activeMappings: resolved } = resolveActiveMappingsForUrl(
              state.profiles,
              state.mappings,
              activeTab.url
            );
            setActiveMappings(resolved);
          } catch {
            // URL parse error
          }
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleStartPicker = async () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        chrome.tabs.sendMessage(
          activeTab.id,
          {
            type: ExtensionMessageType.START_PICKER,
            source: 'popup',
            timestamp: Date.now()
          },
          (response) => {
            if (chrome.runtime.lastError || !response?.success) {
              // Fallback inject if content script wasn't active
              chrome.scripting.executeScript({
                target: { tabId: activeTab.id! },
                files: ['content.js']
              }).then(() => {
                chrome.tabs.sendMessage(activeTab.id!, {
                  type: ExtensionMessageType.START_PICKER,
                  source: 'popup',
                  timestamp: Date.now()
                }).catch(() => {});
              }).catch(() => {});
            }
          }
        );

        // Close popup so user can click element directly on page
        window.close();
      }
    }
  };

  const handleGrantPermission = async () => {
    if (!domain) return;
    const granted = await permissionManager.requestHostPermission(domain);
    if (granted) {
      setHasPermission(true);
      setActionFeedback(`Permanent access granted for ${domain}`);
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, {
            type: ExtensionMessageType.STORAGE_UPDATED,
            timestamp: Date.now()
          }).catch(() => {});
        }
      }
    }
  };

  const handleRevokePermission = async () => {
    if (!domain) return;
    const revoked = await permissionManager.revokeHostPermission(domain);
    if (revoked) {
      setHasPermission(false);
      setActionFeedback(`Access revoked for ${domain}`);
    }
  };

  const handleToggleToolbar = async (enabled: boolean) => {
    if (!preferences || !domain) return;
    const norm = domain.toLowerCase();
    const clean = norm.replace(/^www\./, '');

    const updatedDisabledDomains = enabled
      ? preferences.disabledDomains.filter(
          (d) => d.toLowerCase() !== norm && d.toLowerCase() !== clean
        )
      : Array.from(new Set([...preferences.disabledDomains, norm, clean]));

    await storageRepo.updatePreferences({
      disabledDomains: updatedDisabledDomains
    });
    setPreferences({
      ...preferences,
      disabledDomains: updatedDisabledDomains
    });

    // Notify active tab immediately so toolbar toggles in real time
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        chrome.tabs.sendMessage(activeTab.id, {
          type: ExtensionMessageType.STORAGE_UPDATED,
          timestamp: Date.now()
        }).catch(() => {});
      }
    }
  };

  const handleDeleteMapping = async (mappingId: string) => {
    await storageRepo.deleteMapping(mappingId);
    setActiveMappings((prev) => prev.filter((m) => m.id !== mappingId));
    setActionFeedback('Mapping removed.');
    setTimeout(() => setActionFeedback(null), 3000);

    // Notify tab immediately
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        chrome.tabs.sendMessage(activeTab.id, {
          type: ExtensionMessageType.STORAGE_UPDATED,
          timestamp: Date.now()
        }).catch(() => {});
      }
    }
  };

  const handleTriggerMapping = async (mapping: Mapping) => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        chrome.tabs.sendMessage(
          activeTab.id,
          {
            type: ExtensionMessageType.EXECUTE_MAPPING,
            payload: { mapping },
            source: 'popup',
            timestamp: Date.now()
          },
          (response) => {
            if (response?.success) {
              setActionFeedback(`Executed "${mapping.name}"!`);
            } else {
              setActionFeedback(`Error: Target element not found. Click the trash icon to remove this broken mapping or re-pick the element.`);
            }
            setTimeout(() => setActionFeedback(null), 5000);
          }
        );
      }
    }
  };

  const handleOpenDashboard = () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open('options.html', '_blank');
    }
  };

  return (
    <div
      style={{
        width: '360px',
        maxHeight: '560px',
        overflowY: 'auto',
        padding: '16px',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              backgroundColor: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)'
            }}
          >
            <Zap size={16} />
          </div>
          <div>
            <h1 style={{ fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.2 }}>Assign Key</h1>
            <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>Shortcut & Button Mapper</span>
          </div>
        </div>

        <button
          onClick={handleOpenDashboard}
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-md)',
            padding: '6px',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title="Open Full Dashboard"
        >
          <Settings size={16} />
        </button>
      </div>

      {/* Restricted Page Warning */}
      {isRestrictedPage && (
        <div
          className="glass-panel"
          style={{
            padding: '12px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            backgroundColor: 'var(--warning-bg)',
            borderColor: 'var(--warning-border)'
          }}
        >
          <AlertCircle size={18} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.8125rem' }}>
            <strong>Browser Internal Page</strong>
            <p style={{ marginTop: '2px', color: 'var(--text-secondary)' }}>
              Chrome prevents scripts on internal pages. Open any regular website (e.g. <code>github.com</code> or <code>google.com</code>) to map shortcuts.
            </p>
            <button
              onClick={handleOpenDashboard}
              style={{
                marginTop: '8px',
                padding: '6px 12px',
                backgroundColor: 'var(--primary)',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Open Options Dashboard
            </button>
          </div>
        </div>
      )}

      {/* Active Domain Info Card */}
      {!isRestrictedPage && domain && (
        <div
          className="glass-panel"
          style={{
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{domain}</span>
            </div>

            {hasPermission ? (
              <Badge variant="success">
                <ShieldCheck size={12} style={{ marginRight: '4px' }} />
                Allowed
              </Badge>
            ) : (
              <Badge variant="neutral">
                <Shield size={12} style={{ marginRight: '4px' }} />
                activeTab
              </Badge>
            )}
          </div>

          {/* Permission explanation & action */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem' }}>
            <span style={{ color: 'var(--text-muted)' }}>
              {hasPermission ? 'Automatic shortcuts on reload' : 'Temporary click access'}
            </span>
            {hasPermission ? (
              <button
                onClick={handleRevokePermission}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--danger)',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.75rem'
                }}
              >
                Revoke
              </button>
            ) : (
              <button
                onClick={handleGrantPermission}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--primary)',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.75rem'
                }}
              >
                Allow Always
              </button>
            )}
          </div>

          {/* Floating toolbar on site toggle */}
          {preferences && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '8px',
                borderTop: '1px solid var(--border-subtle)'
              }}
            >
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Floating Toolbar</span>
              <Toggle
                checked={
                  preferences.toolbarEnabled &&
                  !preferences.disabledDomains.some(
                    (d) =>
                      d.toLowerCase() === domain.toLowerCase() ||
                      d.toLowerCase() === domain.toLowerCase().replace(/^www\./, '')
                  )
                }
                onChange={handleToggleToolbar}
              />
            </div>
          )}
        </div>
      )}

      {/* Primary Action: Pick Element */}
      {!isRestrictedPage && (
        <button
          onClick={handleStartPicker}
          style={{
            backgroundColor: 'var(--primary)',
            color: '#ffffff',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            fontWeight: 600,
            fontSize: '0.875rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxShadow: 'var(--shadow-md)',
            transition: 'background-color 0.15s ease'
          }}
        >
          <Crosshair size={16} />
          <span>Visual Element Picker</span>
        </button>
      )}

      {/* Action Execution Feedback Banner */}
      {actionFeedback && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            fontSize: '0.75rem',
            fontWeight: 600,
            textAlign: 'center'
          }}
        >
          {actionFeedback}
        </div>
      )}

      {/* Active Mappings on Current Page */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '8px'
          }}
        >
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Active on this page ({activeMappings.length})
          </span>
          <button
            onClick={handleOpenDashboard}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--primary)',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '2px'
            }}
          >
            Manage <ExternalLink size={11} />
          </button>
        </div>

        {activeMappings.length === 0 ? (
          <div
            style={{
              padding: '24px 12px',
              textAlign: 'center',
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--border-medium)',
              color: 'var(--text-muted)',
              fontSize: '0.8125rem'
            }}
          >
            <Sparkles size={24} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
            <p>No custom shortcuts for this page yet.</p>
            <p style={{ fontSize: '0.75rem', marginTop: '4px' }}>Click Visual Element Picker to assign one!</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {activeMappings.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden' }}>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {m.name}
                  </span>
                  {m.shortcut && (
                    <span className="kbd-badge" style={{ alignSelf: 'flex-start' }}>
                      {m.shortcut.normalizedString}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    onClick={() => handleTriggerMapping(m)}
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      border: '1px solid var(--border-medium)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '4px 8px',
                      color: 'var(--primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 600
                    }}
                    title="Test Action"
                  >
                    <Play size={11} />
                    Test
                  </button>
                  <button
                    onClick={() => handleDeleteMapping(m.id)}
                    style={{
                      backgroundColor: 'transparent',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '4px 6px',
                      color: 'var(--danger)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title="Delete Mapping"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

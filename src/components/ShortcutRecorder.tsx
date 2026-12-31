import React, { useState, useEffect, useRef } from 'react';
import { ShortcutDefinition, TypingBehavior } from '@/types/storage';
import {
  createShortcutFromKeyboardEvent,
  isReservedShortcut
} from '@/core/shortcuts/keyNormalizer';

interface ShortcutRecorderProps {
  value?: ShortcutDefinition;
  onChange: (value?: ShortcutDefinition) => void;
  typingBehavior?: TypingBehavior;
  onTypingBehaviorChange?: (behavior: TypingBehavior) => void;
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  value,
  onChange,
  typingBehavior = 'ignore',
  onTypingBehaviorChange
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [reservedWarning, setReservedWarning] = useState<string | null>(null);
  const recorderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isRecording) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setIsRecording(false);
        setReservedWarning(null);
        return;
      }

      const shortcut = createShortcutFromKeyboardEvent(e, typingBehavior);
      if (shortcut) {
        if (isReservedShortcut(shortcut.normalizedString)) {
          setReservedWarning(
            `"${shortcut.normalizedString}" is a browser/OS reserved combination and cannot be intercepted.`
          );
        } else {
          setReservedWarning(null);
          onChange(shortcut);
          setIsRecording(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isRecording, typingBehavior, onChange]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          ref={recorderRef}
          tabIndex={0}
          onClick={() => {
            setIsRecording(true);
            setReservedWarning(null);
          }}
          onBlur={() => setIsRecording(false)}
          style={{
            flex: 1,
            padding: '8px 14px',
            backgroundColor: isRecording ? 'var(--primary-light)' : 'var(--bg-secondary)',
            border: isRecording ? '2px solid var(--primary)' : '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-md)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: '42px',
            transition: 'all 0.15s ease'
          }}
        >
          {isRecording ? (
            <span style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.875rem' }}>
              Press keys now... (Esc to cancel)
            </span>
          ) : value?.normalizedString ? (
            <span className="kbd-badge" style={{ fontSize: '0.875rem', padding: '4px 10px' }}>
              {value.normalizedString}
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Click to record shortcut
            </span>
          )}

          {value && !isRecording && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(undefined);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '2px 6px',
                borderRadius: '4px'
              }}
              title="Clear shortcut"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {reservedWarning && (
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--danger)',
            backgroundColor: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            padding: '6px 10px',
            borderRadius: 'var(--radius-sm)'
          }}
        >
          ⚠️ {reservedWarning}
        </div>
      )}

      {/* Typing Behavior Options */}
      {onTypingBehaviorChange && value && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            While typing in fields / editors:
          </span>
          <select
            value={typingBehavior}
            onChange={(e) => onTypingBehaviorChange(e.target.value as TypingBehavior)}
            style={{
              padding: '6px 10px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-medium)',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.8125rem'
            }}
          >
            <option value="ignore">Ignore (Don't trigger while typing)</option>
            <option value="allow">Allow (Trigger even when typing in text fields)</option>
            <option value="requireModifier">Require Modifier (Only trigger if Ctrl/Alt/Meta is held)</option>
          </select>
        </div>
      )}
    </div>
  );
};

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PopupApp } from '@/popup/PopupApp';
import { storageRepo } from '@/core/storage/storageRepo';
import { DEFAULT_UNIVERSAL_PROFILE } from '@/types/storage';

describe('PopupApp Component Integration', () => {
  beforeEach(async () => {
    (globalThis as any).__resetMockStorage();
    await storageRepo.resetToDefaults();
  });

  it('renders extension title, visual picker button, and manage link', async () => {
    render(<PopupApp />);

    expect(screen.getByText('Assign Key')).toBeInTheDocument();
    expect(screen.getByText('Visual Element Picker')).toBeInTheDocument();
    expect(screen.getByText(/Manage/i)).toBeInTheDocument();
  });

  it('displays empty state when no mappings exist for current page', async () => {
    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByText(/No custom shortcuts for this page yet/i)).toBeInTheDocument();
    });
  });

  it('displays active shortcuts when mappings are configured', async () => {
    await storageRepo.saveMapping({
      id: 'map-popup-test',
      profileId: DEFAULT_UNIVERSAL_PROFILE.id,
      name: 'Click Subscribe',
      enabled: true,
      shortcut: {
        key: 'S',
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        normalizedString: 'Ctrl+S',
        typingBehavior: 'ignore',
        preventDefault: true,
        stopPropagation: true,
        preventRepeat: true
      },
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      testStatus: 'verified'
    });

    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByText('Click Subscribe')).toBeInTheDocument();
      expect(screen.getByText('Ctrl+S')).toBeInTheDocument();
      expect(screen.getByText('Test')).toBeInTheDocument();
    });
  });

  it('triggers test execution when Test button is clicked', async () => {
    await storageRepo.saveMapping({
      id: 'map-test-btn',
      profileId: DEFAULT_UNIVERSAL_PROFILE.id,
      name: 'Test Trigger',
      enabled: true,
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      testStatus: 'verified'
    });

    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByText('Test Trigger')).toBeInTheDocument();
    });

    const testBtns = screen.getAllByText('Test');
    fireEvent.click(testBtns[0]);

    await waitFor(() => {
      expect(chrome.tabs.sendMessage).toHaveBeenCalled();
    });
  });
});

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OptionsApp } from '@/options/OptionsApp';
import { storageRepo } from '@/core/storage/storageRepo';
import { DEFAULT_UNIVERSAL_PROFILE } from '@/types/storage';

describe('OptionsApp Dashboard Integration', () => {
  beforeEach(async () => {
    (globalThis as any).__resetMockStorage();
    await storageRepo.initialize();
  });

  it('renders dashboard with sidebar navigation tabs', async () => {
    render(<OptionsApp />);

    expect(screen.getByText('Assign Key')).toBeInTheDocument();
    expect(screen.getByText('Mappings & Buttons')).toBeInTheDocument();
    expect(screen.getByText('Profiles')).toBeInTheDocument();
    expect(screen.getByText('Backup & Restore')).toBeInTheDocument();
    expect(screen.getByText('Preferences')).toBeInTheDocument();
  });

  it('allows navigating across tabs', async () => {
    render(<OptionsApp />);

    // Click Profiles tab
    const profilesTab = screen.getByText('Profiles');
    fireEvent.click(profilesTab);

    expect(screen.getByText('Profile Hierarchy')).toBeInTheDocument();
    expect(screen.getByText('Universal Shortcuts')).toBeInTheDocument();

    // Click Preferences tab
    const settingsTab = screen.getByText('Preferences');
    fireEvent.click(settingsTab);

    expect(screen.getByText('User Preferences')).toBeInTheDocument();
    expect(screen.getByText('Enable Floating Toolbar')).toBeInTheDocument();
  });

  it('opens mapping editor modal when Create Mapping is clicked', async () => {
    render(<OptionsApp />);

    const createBtn = screen.getByText('Create Mapping');
    fireEvent.click(createBtn);

    expect(screen.getByText('Edit Mapping')).toBeInTheDocument();
    expect(screen.getByText('Mapping Name')).toBeInTheDocument();
    expect(screen.getByText('Keyboard Shortcut')).toBeInTheDocument();
    expect(screen.getByText('CSS Target Locator')).toBeInTheDocument();
  });

  it('filters mappings by search query', async () => {
    await storageRepo.saveMapping({
      id: 'map-filter-1',
      profileId: DEFAULT_UNIVERSAL_PROFILE.id,
      name: 'Search Bar Focus',
      enabled: true,
      action: { type: 'focus', selectText: true },
      requiresConfirmation: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      testStatus: 'verified'
    });

    await storageRepo.saveMapping({
      id: 'map-filter-2',
      profileId: DEFAULT_UNIVERSAL_PROFILE.id,
      name: 'Dark Mode Switcher',
      enabled: true,
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      testStatus: 'verified'
    });

    render(<OptionsApp />);

    await waitFor(() => {
      expect(screen.getByText('Search Bar Focus')).toBeInTheDocument();
      expect(screen.getByText('Dark Mode Switcher')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search by name/i);
    fireEvent.change(searchInput, { target: { value: 'Dark Mode' } });

    expect(screen.getByText('Dark Mode Switcher')).toBeInTheDocument();
    expect(screen.queryByText('Search Bar Focus')).not.toBeInTheDocument();
  });
});

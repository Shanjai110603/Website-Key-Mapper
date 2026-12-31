import { describe, it, expect } from 'vitest';
import {
  matchesDomain,
  matchesPagePattern,
  resolveActiveProfilesForUrl,
  resolveActiveMappingsForUrl,
  detectConflicts
} from '@/core/profiles/profileResolver';
import { Profile, Mapping, UNIVERSAL_PROFILE_ID } from '@/types/storage';

describe('Profile Resolver & Precedence Engine', () => {
  const universalProfile: Profile = {
    id: UNIVERSAL_PROFILE_ID,
    name: 'Universal',
    scope: 'universal',
    enabled: true,
    priority: 0,
    createdAt: 1000,
    updatedAt: 1000
  };

  const domainProfile: Profile = {
    id: 'p-domain-github',
    name: 'GitHub',
    scope: 'domain',
    domain: 'github.com',
    enabled: true,
    priority: 0,
    createdAt: 2000,
    updatedAt: 2000
  };

  const pagePatternProfile: Profile = {
    id: 'p-page-pr',
    name: 'GitHub PRs',
    scope: 'pagePattern',
    pagePattern: 'github.com/*/pull/*',
    enabled: true,
    priority: 0,
    createdAt: 3000,
    updatedAt: 3000
  };

  it('matches exact and wildcard domains correctly', () => {
    expect(matchesDomain('https://github.com/org/repo', 'github.com')).toBe(true);
    expect(matchesDomain('https://sub.github.com/org/repo', 'github.com')).toBe(true);
    expect(matchesDomain('https://gitlab.com/org/repo', 'github.com')).toBe(false);
    expect(matchesDomain('https://api.example.com/v1', '*.example.com')).toBe(true);
    expect(matchesDomain('https://example.com/v1', '*.example.com')).toBe(true);
  });

  it('matches page pattern wildcards accurately', () => {
    expect(matchesPagePattern('https://github.com/facebook/react/pull/1234', 'github.com/*/pull/*')).toBe(true);
    expect(matchesPagePattern('https://github.com/facebook/react/issues/1234', 'github.com/*/pull/*')).toBe(false);
  });

  it('resolves active profiles in deterministic order: pagePattern > domain > universal', () => {
    const profiles = [universalProfile, domainProfile, pagePatternProfile];
    const targetUrl = 'https://github.com/facebook/react/pull/999';

    const resolved = resolveActiveProfilesForUrl(profiles, targetUrl);
    expect(resolved.length).toBe(3);
    expect(resolved[0].id).toBe(pagePatternProfile.id);
    expect(resolved[1].id).toBe(domainProfile.id);
    expect(resolved[2].id).toBe(universalProfile.id);
  });

  it('overrides duplicate shortcuts based on profile precedence', () => {
    const profiles = [universalProfile, domainProfile, pagePatternProfile];
    const targetUrl = 'https://github.com/facebook/react/pull/999';

    const universalMapping: Mapping = {
      id: 'm-uni-1',
      profileId: universalProfile.id,
      name: 'Global Search',
      enabled: true,
      shortcut: {
        key: 'K',
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        normalizedString: 'Ctrl+K',
        typingBehavior: 'ignore',
        preventDefault: true,
        stopPropagation: true,
        preventRepeat: true
      },
      action: { type: 'focus', selectText: false },
      requiresConfirmation: false,
      createdAt: 1,
      updatedAt: 1,
      testStatus: 'verified'
    };

    const prSpecificMapping: Mapping = {
      id: 'm-pr-1',
      profileId: pagePatternProfile.id,
      name: 'PR Search Override',
      enabled: true,
      shortcut: {
        key: 'K',
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        normalizedString: 'Ctrl+K',
        typingBehavior: 'ignore',
        preventDefault: true,
        stopPropagation: true,
        preventRepeat: true
      },
      action: { type: 'focus', selectText: true },
      requiresConfirmation: false,
      createdAt: 2,
      updatedAt: 2,
      testStatus: 'verified'
    };

    const { activeMappings, overriddenMappings } = resolveActiveMappingsForUrl(
      profiles,
      [universalMapping, prSpecificMapping],
      targetUrl
    );

    // The PR-specific mapping wins because of higher precedence
    expect(activeMappings.length).toBe(1);
    expect(activeMappings[0].id).toBe(prSpecificMapping.id);
    expect(overriddenMappings.length).toBe(1);
    expect(overriddenMappings[0].id).toBe(universalMapping.id);
  });

  it('detects shortcut conflicts across profiles', () => {
    const profiles = [universalProfile, domainProfile];
    const mapping1: Mapping = {
      id: 'm-1',
      profileId: universalProfile.id,
      name: 'M1',
      enabled: true,
      shortcut: {
        key: 'J',
        ctrlKey: false,
        altKey: true,
        shiftKey: false,
        metaKey: false,
        normalizedString: 'Alt+J',
        typingBehavior: 'ignore',
        preventDefault: true,
        stopPropagation: true,
        preventRepeat: true
      },
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: 1,
      updatedAt: 1,
      testStatus: 'untested'
    };

    const mapping2: Mapping = {
      id: 'm-2',
      profileId: domainProfile.id,
      name: 'M2',
      enabled: true,
      shortcut: {
        key: 'J',
        ctrlKey: false,
        altKey: true,
        shiftKey: false,
        metaKey: false,
        normalizedString: 'Alt+J',
        typingBehavior: 'ignore',
        preventDefault: true,
        stopPropagation: true,
        preventRepeat: true
      },
      action: { type: 'click', clickCount: 1, waitForNavigation: false },
      requiresConfirmation: false,
      createdAt: 2,
      updatedAt: 2,
      testStatus: 'untested'
    };

    const conflicts = detectConflicts(profiles, [mapping1, mapping2]);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].shortcutString).toBe('Alt+J');
    expect(conflicts[0].type).toBe('precedence-override');
    expect(conflicts[0].winnerId).toBe('m-2'); // domain wins over universal
  });
});

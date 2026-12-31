import { Profile, Mapping, UNIVERSAL_PROFILE_ID } from '@/types/storage';

export interface ShortcutConflict {
  shortcutString: string;
  mappingA: Mapping;
  mappingB: Mapping;
  profileA: Profile;
  profileB: Profile;
  type: 'same-profile' | 'precedence-override' | 'cross-scope-collision';
  winnerId?: string; // Which mapping wins according to precedence
}

/**
 * Checks if a given URL matches a domain string
 * Supports wildcards like "*.example.com" or exact "example.com"
 */
export function matchesDomain(url: string, domainPattern?: string): boolean {
  if (!domainPattern) return false;

  try {
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname.toLowerCase();
    const pattern = domainPattern.toLowerCase().trim();

    if (host === pattern) {
      return true;
    }

    if (pattern.startsWith('*.')) {
      const rootDomain = pattern.slice(2);
      return host === rootDomain || host.endsWith('.' + rootDomain);
    }

    // Direct sub-domain match
    if (host.endsWith('.' + pattern)) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Checks if a URL matches a wildcard or glob page pattern
 * Example pattern: "github.com/* /pull/*"
 */
export function matchesPagePattern(url: string, pattern?: string): boolean {
  if (!pattern) return false;

  try {
    const cleanUrl = url.replace(/^https?:\/\//, '').toLowerCase();
    const cleanPattern = pattern.replace(/^https?:\/\//, '').toLowerCase().trim();

    // Convert simple wildcard * into regex
    const escaped = cleanPattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');

    const regex = new RegExp(`^${escaped}$`, 'i');
    return regex.test(cleanUrl) || regex.test(url);
  } catch {
    return false;
  }
}

/**
 * Determines if a profile applies to a given URL
 */
export function isProfileApplicable(profile: Profile, url: string): boolean {
  if (!profile.enabled) {
    return false;
  }

  if (profile.scope === 'universal' || profile.id === UNIVERSAL_PROFILE_ID) {
    return true;
  }

  if (profile.scope === 'domain') {
    return matchesDomain(url, profile.domain);
  }

  if (profile.scope === 'pagePattern') {
    return matchesPagePattern(url, profile.pagePattern);
  }

  return false;
}

/**
 * Resolves all active profiles for a given URL sorted by precedence:
 * Page Pattern (highest) > Domain (medium) > Universal (lowest)
 */
export function resolveActiveProfilesForUrl(profiles: Profile[], url: string): Profile[] {
  const applicable = profiles.filter((p) => isProfileApplicable(p, url));

  return applicable.sort((a, b) => {
    // 1. Scope precedence
    const scopeRank = (scope: Profile['scope']) => {
      switch (scope) {
        case 'pagePattern': return 3;
        case 'domain': return 2;
        case 'universal': return 1;
        default: return 0;
      }
    };

    const rankDiff = scopeRank(b.scope) - scopeRank(a.scope);
    if (rankDiff !== 0) return rankDiff;

    // 2. Custom priority
    const priorityDiff = (b.priority || 0) - (a.priority || 0);
    if (priorityDiff !== 0) return priorityDiff;

    // 3. Most recently updated first
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

/**
 * Resolves all active mappings for a given URL, applying precedence and overriding duplicate shortcuts
 */
export function resolveActiveMappingsForUrl(
  profiles: Profile[],
  mappings: Mapping[],
  url: string
): {
  activeMappings: Mapping[];
  overriddenMappings: Mapping[];
} {
  const activeProfiles = resolveActiveProfilesForUrl(profiles, url);
  const activeProfileIds = new Set(activeProfiles.map((p) => p.id));

  // Filter mappings to those belonging to active profiles and enabled
  const applicableMappings = mappings.filter(
    (m) => m.enabled && activeProfileIds.has(m.profileId)
  );

  // Group by shortcut combination to resolve precedence
  const shortcutMap = new Map<string, Mapping>();
  const activeMappings: Mapping[] = [];
  const overriddenMappings: Mapping[] = [];

  // Iterate in precedence order
  for (const profile of activeProfiles) {
    const profileMappings = applicableMappings.filter((m) => m.profileId === profile.id);

    for (const mapping of profileMappings) {
      if (!mapping.shortcut?.normalizedString) {
        // Mappings without shortcuts (e.g. button-only) always activate
        activeMappings.push(mapping);
        continue;
      }

      const key = mapping.shortcut.normalizedString.toLowerCase();
      if (!shortcutMap.has(key)) {
        shortcutMap.set(key, mapping);
        activeMappings.push(mapping);
      } else {
        // Already claimed by a higher-precedence profile
        overriddenMappings.push(mapping);
      }
    }
  }

  return { activeMappings, overriddenMappings };
}

/**
 * Detects conflicts between mappings across profiles or within the same profile
 */
export function detectConflicts(
  profiles: Profile[],
  mappings: Mapping[]
): ShortcutConflict[] {
  const conflicts: ShortcutConflict[] = [];
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  // Only consider enabled mappings with shortcuts
  const withShortcuts = mappings.filter((m) => m.enabled && m.shortcut?.normalizedString);

  for (let i = 0; i < withShortcuts.length; i++) {
    for (let j = i + 1; j < withShortcuts.length; j++) {
      const mA = withShortcuts[i];
      const mB = withShortcuts[j];

      if (
        mA.shortcut!.normalizedString.toLowerCase() ===
        mB.shortcut!.normalizedString.toLowerCase()
      ) {
        const pA = profileMap.get(mA.profileId);
        const pB = profileMap.get(mB.profileId);
        if (!pA || !pB) continue;

        let type: ShortcutConflict['type'] = 'same-profile';
        let winnerId: string | undefined = undefined;

        if (pA.id === pB.id) {
          type = 'same-profile';
          // Same profile collision: later updated one is not deterministic, mark both
        } else if (pA.scope !== pB.scope) {
          type = 'precedence-override';
          const scopeRank = (s: Profile['scope']) => (s === 'pagePattern' ? 3 : s === 'domain' ? 2 : 1);
          winnerId = scopeRank(pA.scope) > scopeRank(pB.scope) ? mA.id : mB.id;
        } else {
          type = 'cross-scope-collision';
        }

        conflicts.push({
          shortcutString: mA.shortcut!.normalizedString,
          mappingA: mA,
          mappingB: mB,
          profileA: pA,
          profileB: pB,
          type,
          winnerId
        });
      }
    }
  }

  return conflicts;
}

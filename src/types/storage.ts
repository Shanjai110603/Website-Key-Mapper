import { z } from 'zod';
import { ActionConfigSchema } from './actions';

export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Target Locator Schema
 */
export const TargetLocatorSchema = z.object({
  id: z.string(),
  primarySelector: z.string().min(1),
  fallbackSelectors: z.array(z.string()).default([]),
  strategy: z.enum([
    'id',
    'data-attribute',
    'aria',
    'role-and-name',
    'text-content',
    'css-path',
    'form-control'
  ]),
  elementTag: z.string().optional(),
  elementText: z.string().max(200).optional(),
  accessibleName: z.string().max(200).optional(),
  confidence: z.enum(['high', 'medium', 'low']).default('high'),
  isAmbiguous: z.boolean().default(false),
  expectedMatchCount: z.number().int().default(1),
  domainScope: z.string().optional()
});

export type TargetLocator = z.infer<typeof TargetLocatorSchema>;

/**
 * Typing Field Behavior
 */
export const TypingBehaviorSchema = z.enum([
  'ignore',           // Do NOT fire shortcut if user is typing in input/textarea/contenteditable
  'allow',            // Allow shortcut even while typing
  'requireModifier'   // Only allow while typing if a modifier key (Ctrl/Alt/Meta) is pressed
]);

export type TypingBehavior = z.infer<typeof TypingBehaviorSchema>;

/**
 * Keyboard Shortcut Definition
 */
export const ShortcutDefinitionSchema = z.object({
  key: z.string().min(1),             // Normalized key representation, e.g. "k", "Enter", "F2"
  code: z.string().optional(),        // e.g. "KeyK", "Enter"
  ctrlKey: z.boolean().default(false),
  altKey: z.boolean().default(false),
  shiftKey: z.boolean().default(false),
  metaKey: z.boolean().default(false),
  normalizedString: z.string().min(1), // e.g. "Ctrl+Shift+K", "Alt+J", "F2"
  typingBehavior: TypingBehaviorSchema.default('ignore'),
  preventDefault: z.boolean().default(true),
  stopPropagation: z.boolean().default(true),
  preventRepeat: z.boolean().default(true) // Ignore e.repeat keypresses
});

export type ShortcutDefinition = z.infer<typeof ShortcutDefinitionSchema>;

/**
 * Button Placement & Style
 */
export const ButtonPlacementSchema = z.enum(['popup', 'toolbar', 'both', 'none']);
export type ButtonPlacement = z.infer<typeof ButtonPlacementSchema>;

export const ButtonPresentationSchema = z.object({
  enabled: z.boolean().default(true),
  label: z.string().min(1).max(40),
  icon: z.string().default('Zap'), // Lucide icon identifier
  tooltip: z.string().max(100).optional(),
  color: z.string().default('default'), // 'default' | 'primary' | 'accent' | 'danger'
  placement: ButtonPlacementSchema.default('both'),
  group: z.string().max(30).optional(),
  order: z.number().int().default(0)
});

export type ButtonPresentation = z.infer<typeof ButtonPresentationSchema>;

/**
 * Verification / Test Status of a Mapping Target
 */
export const TestStatusSchema = z.enum([
  'untested',
  'verified',
  'failed',
  'ambiguous',
  'missing'
]);

export type TestStatus = z.infer<typeof TestStatusSchema>;

/**
 * Core Action Mapping Schema
 */
export const MappingSchema = z.object({
  id: z.string().min(1),
  profileId: z.string(),
  name: z.string().min(1).max(80),
  description: z.string().max(250).optional(),
  enabled: z.boolean().default(true),
  shortcut: ShortcutDefinitionSchema.optional(),
  targetLocator: TargetLocatorSchema.optional(), // Some actions like navigate do not require a DOM target
  action: ActionConfigSchema,
  button: ButtonPresentationSchema.optional(),
  requiresConfirmation: z.boolean().optional().default(false),
  highImpactWarning: z.string().max(150).optional(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  lastTestedAt: z.number().int().optional(),
  testStatus: TestStatusSchema.default('untested')
});

export type Mapping = z.infer<typeof MappingSchema>;

/**
 * Profile Scope & Definition
 */
export const ProfileScopeSchema = z.enum(['universal', 'domain', 'pagePattern']);
export type ProfileScope = z.infer<typeof ProfileScopeSchema>;

export const ProfileSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(50),
  scope: ProfileScopeSchema,
  domain: z.string().optional(),          // e.g. "github.com"
  pagePattern: z.string().optional(),     // e.g. "github.com/*/pull/*" or wildcard
  enabled: z.boolean().default(true),
  priority: z.number().int().default(0),  // Higher priority takes precedence
  createdAt: z.number().int(),
  updatedAt: z.number().int()
});

export type Profile = z.infer<typeof ProfileSchema>;

/**
 * User Preferences Schema
 */
export const UserPreferencesSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  toolbarEnabled: z.boolean().default(true),
  toolbarPosition: z.enum([
    'top-right',
    'top-left',
    'bottom-right',
    'bottom-left'
  ]).default('bottom-right'),
  toolbarCollapsed: z.boolean().default(false),
  confirmHighImpact: z.boolean().default(true),
  enableDiagnostics: z.boolean().default(true),
  disabledDomains: z.array(z.string()).default([]) // Instant blacklist of websites
});

export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

/**
 * Local Diagnostics Entry
 */
export const DiagnosticEntrySchema = z.object({
  id: z.string(),
  timestamp: z.number().int(),
  level: z.enum(['info', 'warn', 'error']),
  category: z.enum(['shortcut', 'action', 'locator', 'storage', 'permission', 'picker']),
  message: z.string(),
  details: z.record(z.any()).optional()
});

export type DiagnosticEntry = z.infer<typeof DiagnosticEntrySchema>;

/**
 * Root Extension Storage State
 */
export const StorageStateSchema = z.object({
  schemaVersion: z.number().int().default(CURRENT_SCHEMA_VERSION),
  profiles: z.array(ProfileSchema).default([]),
  mappings: z.array(MappingSchema).default([]),
  preferences: UserPreferencesSchema.default({
    theme: 'system',
    toolbarEnabled: true,
    toolbarPosition: 'bottom-right',
    toolbarCollapsed: false,
    confirmHighImpact: true,
    enableDiagnostics: true,
    disabledDomains: []
  }),
  diagnostics: z.array(DiagnosticEntrySchema).default([])
});

export type StorageState = z.infer<typeof StorageStateSchema>;

/**
 * Default Universal Profile ID
 */
export const UNIVERSAL_PROFILE_ID = 'profile-universal';

export const DEFAULT_UNIVERSAL_PROFILE: Profile = {
  id: UNIVERSAL_PROFILE_ID,
  name: 'Universal Shortcuts',
  scope: 'universal',
  enabled: true,
  priority: 0,
  createdAt: Date.now(),
  updatedAt: Date.now()
};

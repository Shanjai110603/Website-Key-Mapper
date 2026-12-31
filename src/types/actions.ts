import { z } from 'zod';

/**
 * Supported Action Types
 */
export const ActionTypeSchema = z.enum([
  'click',
  'playPause',
  'focus',
  'scroll',
  'enterText',
  'navigate',
  'toggle',
  'copySelection',
  'sequence'
]);

export type ActionType = z.infer<typeof ActionTypeSchema>;

/**
 * Click Action Config
 */
export const ClickActionConfigSchema = z.object({
  type: z.literal('click'),
  clickCount: z.number().int().min(1).max(3).default(1),
  waitForNavigation: z.boolean().default(false)
});

/**
 * Focus Action Config
 */
export const FocusActionConfigSchema = z.object({
  type: z.literal('focus'),
  selectText: z.boolean().default(false)
});

/**
 * Scroll Action Config
 */
export const ScrollActionConfigSchema = z.object({
  type: z.literal('scroll'),
  behavior: z.enum(['smooth', 'auto']).default('smooth'),
  block: z.enum(['start', 'center', 'end', 'nearest']).default('center'),
  position: z.enum(['toElement', 'top', 'bottom', 'byOffset']).default('toElement'),
  offsetY: z.number().optional()
});

/**
 * Enter Text Action Config
 */
export const EnterTextConfigSchema = z.object({
  type: z.literal('enterText'),
  text: z.string().max(2000),
  mode: z.enum(['append', 'replace']).default('replace'),
  submitOnEnter: z.boolean().default(false)
});

/**
 * Navigate Action Config (Safety validated URLs)
 */
export const NavigateConfigSchema = z.object({
  type: z.literal('navigate'),
  url: z.string().url().refine(
    (url) => url.startsWith('http://') || url.startsWith('https://'),
    { message: 'Only http and https protocols are permitted for security' }
  ),
  newTab: z.boolean().default(false)
});

/**
 * Toggle Action Config (for checkboxes, switches, aria-checked)
 */
export const ToggleConfigSchema = z.object({
  type: z.literal('toggle'),
  forceState: z.enum(['toggle', 'check', 'uncheck']).default('toggle')
});

/**
 * Copy Selection Action Config
 */
export const CopySelectionConfigSchema = z.object({
  type: z.literal('copySelection'),
  fallbackFromTarget: z.boolean().default(true) // if no text is actively selected, copies target element's textContent or value
});

/**
 * Play / Pause Media Action Config (for <audio>, <video>, and media players)
 */
export const PlayPauseActionConfigSchema = z.object({
  type: z.literal('playPause'),
  forceState: z.enum(['toggle', 'play', 'pause']).default('toggle')
});

export type PlayPauseActionConfig = z.infer<typeof PlayPauseActionConfigSchema>;

/**
 * Base single action definition
 */
export const SingleActionConfigSchema = z.discriminatedUnion('type', [
  ClickActionConfigSchema,
  PlayPauseActionConfigSchema,
  FocusActionConfigSchema,
  ScrollActionConfigSchema,
  EnterTextConfigSchema,
  NavigateConfigSchema,
  ToggleConfigSchema,
  CopySelectionConfigSchema
]);

export type SingleActionConfig = z.infer<typeof SingleActionConfigSchema>;

/**
 * Sequence Step Config
 */
export const SequenceStepSchema = z.object({
  id: z.string(),
  action: SingleActionConfigSchema,
  delayMs: z.number().int().min(0).max(5000).default(100),
  overrideLocatorId: z.string().optional() // if step targets a different locator than the mapping target
});

export type SequenceStep = z.infer<typeof SequenceStepSchema>;

/**
 * Sequence Action Config
 */
export const SequenceActionConfigSchema = z.object({
  type: z.literal('sequence'),
  steps: z.array(SequenceStepSchema).min(1).max(10)
});

export type SequenceActionConfig = z.infer<typeof SequenceActionConfigSchema>;

/**
 * Complete Action Config
 */
export const ActionConfigSchema = z.union([
  SingleActionConfigSchema,
  SequenceActionConfigSchema
]);

export type ActionConfig = z.infer<typeof ActionConfigSchema>;

/**
 * Action Execution Result
 */
export interface ActionExecutionResult {
  success: boolean;
  actionType: ActionType;
  dispatchedAt: number;
  elementFound: boolean;
  message?: string;
  error?: string;
  matchedCount?: number;
  durationMs?: number;
}

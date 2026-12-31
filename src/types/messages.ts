import { z } from 'zod';
import { TargetLocator, TargetLocatorSchema } from './storage';

/**
 * Message Type Enumeration
 */
export const ExtensionMessageType = {
  // Picker
  START_PICKER: 'START_PICKER',
  STOP_PICKER: 'STOP_PICKER',
  ELEMENT_PICKED: 'ELEMENT_PICKED',
  PICKER_CANCELLED: 'PICKER_CANCELLED',

  // Locator Testing
  TEST_LOCATOR: 'TEST_LOCATOR',
  TEST_LOCATOR_RESULT: 'TEST_LOCATOR_RESULT',

  // Action Execution
  EXECUTE_MAPPING: 'EXECUTE_MAPPING',
  EXECUTE_ACTION: 'EXECUTE_ACTION',

  // Context & State
  GET_PAGE_CONTEXT: 'GET_PAGE_CONTEXT',
  PAGE_CONTEXT_RESULT: 'PAGE_CONTEXT_RESULT',
  STORAGE_UPDATED: 'STORAGE_UPDATED',
  TOGGLE_TOOLBAR: 'TOGGLE_TOOLBAR',

  // Permissions
  CHECK_HOST_PERMISSION: 'CHECK_HOST_PERMISSION',
  REQUEST_HOST_PERMISSION: 'REQUEST_HOST_PERMISSION',
  REVOKE_HOST_PERMISSION: 'REVOKE_HOST_PERMISSION'
} as const;

export type ExtensionMessageType = typeof ExtensionMessageType[keyof typeof ExtensionMessageType];

/**
 * Locator Test Request & Response
 */
export const TestLocatorRequestPayload = z.object({
  locator: TargetLocatorSchema,
  highlight: z.boolean().default(true)
});

export type TestLocatorRequestPayload = z.infer<typeof TestLocatorRequestPayload>;

export interface TestLocatorResultPayload {
  found: boolean;
  matchCount: number;
  tagName?: string;
  accessibleName?: string;
  isVisible?: boolean;
  isClickable?: boolean;
  isAmbiguous: boolean;
  confidence: 'high' | 'medium' | 'low';
  previewText?: string;
}

/**
 * Element Picked Payload
 */
export interface ElementPickedPayload {
  locator: TargetLocator;
  elementDetails: {
    tagName: string;
    id?: string;
    classList: string[];
    role?: string;
    accessibleName?: string;
    textSnippet?: string;
    attributes: Record<string, string>;
  };
}

/**
 * Page Context Payload
 */
export interface PageContextPayload {
  url: string;
  domain: string;
  title: string;
  hasPermission: boolean;
  activeProfileIds: string[];
  activeMappingsCount: number;
  toolbarVisible: boolean;
}

/**
 * Message Wrapper Interface
 */
export interface ExtensionMessage<T = any> {
  type: ExtensionMessageType;
  payload?: T;
  source?: 'popup' | 'options' | 'background' | 'content';
  timestamp: number;
}

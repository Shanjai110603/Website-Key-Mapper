import { DiagnosticEntry } from '@/types/storage';

const MAX_DIAGNOSTIC_ENTRIES = 150;

class DiagnosticsLogger {
  private inMemoryLogs: DiagnosticEntry[] = [];
  private listeners: ((entries: DiagnosticEntry[]) => void)[] = [];

  constructor() {
    this.loadFromStorage();
  }

  private async loadFromStorage(): Promise<void> {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const data = await chrome.storage.local.get('diagnostics');
        if (Array.isArray(data.diagnostics)) {
          this.inMemoryLogs = data.diagnostics.slice(-MAX_DIAGNOSTIC_ENTRIES);
          this.notifyListeners();
        }
      }
    } catch {
      // Storage access may fail during early bootstrap; fallback to memory
    }
  }

  public log(
    level: 'info' | 'warn' | 'error',
    category: DiagnosticEntry['category'],
    message: string,
    details?: Record<string, any>
  ): DiagnosticEntry {
    const entry: DiagnosticEntry = {
      id: `diag-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      level,
      category,
      message,
      details: details ? JSON.parse(JSON.stringify(details)) : undefined
    };

    this.inMemoryLogs.push(entry);
    if (this.inMemoryLogs.length > MAX_DIAGNOSTIC_ENTRIES) {
      this.inMemoryLogs.shift();
    }

    this.notifyListeners();
    this.persistToStorage();
    return entry;
  }

  public info(category: DiagnosticEntry['category'], message: string, details?: Record<string, any>): DiagnosticEntry {
    return this.log('info', category, message, details);
  }

  public warn(category: DiagnosticEntry['category'], message: string, details?: Record<string, any>): DiagnosticEntry {
    return this.log('warn', category, message, details);
  }

  public error(category: DiagnosticEntry['category'], message: string, details?: Record<string, any>): DiagnosticEntry {
    return this.log('error', category, message, details);
  }

  public getEntries(): DiagnosticEntry[] {
    return [...this.inMemoryLogs];
  }

  public clear(): void {
    this.inMemoryLogs = [];
    this.notifyListeners();
    this.persistToStorage();
  }

  public subscribe(listener: (entries: DiagnosticEntry[]) => void): () => void {
    this.listeners.push(listener);
    listener([...this.inMemoryLogs]);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    const snapshot = [...this.inMemoryLogs];
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener error
      }
    }
  }

  private persistTimer: any = null;

  private persistToStorage(): void {
    // Content scripts should never write diagnostic logs to chrome.storage.local
    if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
      return;
    }

    if (this.persistTimer) return;

    this.persistTimer = setTimeout(async () => {
      this.persistTimer = null;
      try {
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          await chrome.storage.local.set({ diagnostics: this.inMemoryLogs });
        }
      } catch {
        // Ignore background persistence failure
      }
    }, 5000);
  }
}

export const logger = new DiagnosticsLogger();

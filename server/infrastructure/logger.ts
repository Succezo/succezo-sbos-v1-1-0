import { platformEnv } from '../config/env';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /(authorization|password|passwd|secret|token|apikey|api_key|privatekey|cookie|credential|ciphertext)/i;

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ') && value.length > 16) {
      return 'Bearer [REDACTED]';
    }
    return value.length > 1000 ? `${value.slice(0, 1000)}...[truncated]` : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  moduleId?: string;
  correlationId?: string;
  tenantId?: string;
  message: string;
  meta?: Record<string, unknown>;
}

export interface ILogger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  child(bindings: { moduleId?: string; correlationId?: string; tenantId?: string }): ILogger;
}

export class StructuredLogger implements ILogger {
  private readonly service: string;
  private readonly moduleId?: string;
  private readonly correlationId?: string;
  private readonly tenantId?: string;
  private readonly minPriority: number;
  private readonly sink?: (entry: StructuredLogEntry) => void;

  constructor(options?: {
    service?: string;
    moduleId?: string;
    correlationId?: string;
    tenantId?: string;
    level?: LogLevel;
    sink?: (entry: StructuredLogEntry) => void;
  }) {
    this.service = options?.service || 'succezo-platform';
    this.moduleId = options?.moduleId;
    this.correlationId = options?.correlationId;
    this.tenantId = options?.tenantId;
    this.minPriority = LEVEL_PRIORITY[options?.level || platformEnv.logLevel] ?? LEVEL_PRIORITY.info;
    this.sink = options?.sink;
  }

  private emit(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    if (LEVEL_PRIORITY[level] < this.minPriority) return;

    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      service: this.service,
      ...(this.moduleId ? { moduleId: this.moduleId } : {}),
      ...(this.correlationId ? { correlationId: this.correlationId } : {}),
      ...(this.tenantId ? { tenantId: this.tenantId } : {}),
      message,
      ...(meta ? { meta: redactValue(meta) as Record<string, unknown> } : {}),
    };

    if (this.sink) {
      this.sink(entry);
      return;
    }

    if (platformEnv.nodeEnv === 'test' && level !== 'error') {
      return;
    }

    const line = JSON.stringify(entry);
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.emit('debug', message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.emit('info', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.emit('warn', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.emit('error', message, meta);
  }

  child(bindings: { moduleId?: string; correlationId?: string; tenantId?: string }): ILogger {
    return new StructuredLogger({
      service: this.service,
      moduleId: bindings.moduleId ?? this.moduleId,
      correlationId: bindings.correlationId ?? this.correlationId,
      tenantId: bindings.tenantId ?? this.tenantId,
      sink: this.sink,
    });
  }
}

export const platformLogger: ILogger = new StructuredLogger({
  service: 'succezo-platform',
});

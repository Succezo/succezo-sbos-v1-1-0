import crypto from 'crypto';
import { platformLogger } from './logger';

export type BackgroundJobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'dead_lettered';

export interface BackgroundJobEnvelope<TPayload = Record<string, unknown>> {
  id: string;
  moduleId: string;
  tenantId: string;
  jobType: string;
  payload: TPayload;
  status: BackgroundJobStatus;
  attempts: number;
  maxRetries: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type BackgroundJobHandler<TPayload = Record<string, unknown>> = (
  job: BackgroundJobEnvelope<TPayload>
) => Promise<void> | void;

export interface IBackgroundJobQueue {
  readonly providerName: string;
  registerHandler<TPayload = Record<string, unknown>>(
    moduleId: string,
    jobType: string,
    handler: BackgroundJobHandler<TPayload>
  ): () => void;
  enqueue<TPayload = Record<string, unknown>>(params: {
    moduleId: string;
    tenantId: string;
    jobType: string;
    payload: TPayload;
    maxRetries?: number;
  }): Promise<BackgroundJobEnvelope<TPayload>>;
  listJobs(filter?: { moduleId?: string; tenantId?: string; status?: BackgroundJobStatus }): BackgroundJobEnvelope[];
  healthCheck(): Promise<{
    healthy: boolean;
    provider: string;
    registeredHandlers: number;
    totalJobs: number;
    deadLettered: number;
  }>;
}

export class InProcessJobQueue implements IBackgroundJobQueue {
  public readonly providerName = 'in-process-async-queue';
  private readonly handlers = new Map<string, BackgroundJobHandler<any>>();
  private readonly jobs: BackgroundJobEnvelope[] = [];
  private readonly maxRetainedJobs = 500;

  private handlerKey(moduleId: string, jobType: string): string {
    return `${moduleId}::${jobType}`;
  }

  registerHandler<TPayload = Record<string, unknown>>(
    moduleId: string,
    jobType: string,
    handler: BackgroundJobHandler<TPayload>
  ): () => void {
    const key = this.handlerKey(moduleId, jobType);
    this.handlers.set(key, handler);
    return () => {
      if (this.handlers.get(key) === handler) {
        this.handlers.delete(key);
      }
    };
  }

  async enqueue<TPayload = Record<string, unknown>>(params: {
    moduleId: string;
    tenantId: string;
    jobType: string;
    payload: TPayload;
    maxRetries?: number;
  }): Promise<BackgroundJobEnvelope<TPayload>> {
    const now = new Date().toISOString();
    const job: BackgroundJobEnvelope<TPayload> = {
      id: `job:${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      moduleId: params.moduleId,
      tenantId: params.tenantId,
      jobType: params.jobType,
      payload: params.payload,
      status: 'queued',
      attempts: 0,
      maxRetries: Math.max(0, Math.min(5, params.maxRetries ?? 2)),
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.unshift(job as BackgroundJobEnvelope);
    if (this.jobs.length > this.maxRetainedJobs) {
      this.jobs.length = this.maxRetainedJobs;
    }

    const handler = this.handlers.get(this.handlerKey(params.moduleId, params.jobType));
    if (handler) {
      await this.executeJob(job, handler);
    }
    return job;
  }

  private async executeJob<TPayload>(
    job: BackgroundJobEnvelope<TPayload>,
    handler: BackgroundJobHandler<TPayload>
  ): Promise<void> {
    while (job.attempts <= job.maxRetries) {
      job.attempts += 1;
      job.status = 'running';
      job.updatedAt = new Date().toISOString();
      try {
        await handler(job);
        job.status = 'completed';
        job.completedAt = new Date().toISOString();
        job.updatedAt = job.completedAt;
        return;
      } catch (err: any) {
        job.lastError = err?.message || 'Background job execution failed';
        job.updatedAt = new Date().toISOString();
        if (job.attempts > job.maxRetries) {
          job.status = 'dead_lettered';
          platformLogger.warn('Background job dead-lettered after retries', {
            moduleId: job.moduleId,
            tenantId: job.tenantId,
            jobId: job.id,
            jobType: job.jobType,
            attempts: job.attempts,
            error: job.lastError,
          });
          return;
        }
      }
    }
  }

  listJobs(filter?: {
    moduleId?: string;
    tenantId?: string;
    status?: BackgroundJobStatus;
  }): BackgroundJobEnvelope[] {
    return this.jobs.filter((job) => {
      if (filter?.moduleId && job.moduleId !== filter.moduleId) return false;
      if (filter?.tenantId && job.tenantId !== filter.tenantId) return false;
      if (filter?.status && job.status !== filter.status) return false;
      return true;
    });
  }

  async healthCheck() {
    return {
      healthy: true,
      provider: this.providerName,
      registeredHandlers: this.handlers.size,
      totalJobs: this.jobs.length,
      deadLettered: this.jobs.filter((j) => j.status === 'dead_lettered').length,
    };
  }
}

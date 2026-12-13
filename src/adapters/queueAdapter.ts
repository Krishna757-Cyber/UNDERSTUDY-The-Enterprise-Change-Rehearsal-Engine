import type { ProbeResult, QueueMessage, QueuePort } from './types';

const QUEUE_KEY = 'understudy-rehearsal-queue';
const MAX_BATCH_SIZE = 50;

export class ForgeQueueAdapter implements QueuePort {
  public async probe(): Promise<ProbeResult> {
    try {
      if (!QUEUE_KEY) {
        return { ok: false, state: 'UNAVAILABLE', detail: 'Queue key not configured' };
      }
      return {
        ok: true,
        state: 'LIVE',
        detail: `Forge Async Queue (${QUEUE_KEY}) configured`,
      };
    } catch (err) {
      return {
        ok: false,
        state: 'UNAVAILABLE',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  public async push(messages: QueueMessage[]): Promise<{ jobId?: string }> {
    if (messages.length === 0) return {};
    const { Queue } = await import('@forge/events');
    const queue = new Queue<QueueMessage>({ key: QUEUE_KEY });
    let lastJobId: string | undefined;
    for (let i = 0; i < messages.length; i += MAX_BATCH_SIZE) {
      const batch = messages.slice(i, i + MAX_BATCH_SIZE).map((msg) => ({ body: msg }));
      const result = await queue.push(batch);
      if (result.jobId) lastJobId = result.jobId;
    }
    return { jobId: lastJobId };
  }

  public async publishRealtime(channel: string, payload: Record<string, unknown>): Promise<void> {
    try {
      const { publish } = await import('@forge/realtime');
      await publish(channel, payload);
    } catch {
      // Non-fatal: UI polls with backoff when realtime WebSocket is unavailable.
    }
  }
}

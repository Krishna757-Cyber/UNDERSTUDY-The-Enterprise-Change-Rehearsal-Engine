import type { ModelDetails } from '@forge/llm';
import { UnderstudyError } from '../domain/errors';
import type { LlmChatRequest, LlmChatResult, LlmPort, ProbeResult } from './types';

function extractResponseText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (part && typeof part === 'object' && 'text' in part) {
          return String((part as { text: unknown }).text ?? '');
        }
        return '';
      })
      .join('');
  }
  return '';
}

export class ForgeLlmAdapter implements LlmPort {
  private cachedModels: ModelDetails[] = [];

  private async ensureModels(): Promise<ModelDetails[]> {
    if (this.cachedModels.length > 0) return this.cachedModels;
    const { list } = await import('@forge/llm');
    const response = await list();
    this.cachedModels = (response.models ?? []).filter((m) => m.status === 'active');
    return this.cachedModels;
  }

  public async probe(): Promise<ProbeResult> {
    try {
      const models = await this.ensureModels();
      if (models.length === 0) {
        return {
          ok: false,
          state: 'UNAVAILABLE',
          detail: 'Forge LLM list() returned 0 active models',
        };
      }
      const names = models.map((m) => `${m.model} (${m.class})`).join(', ');
      return {
        ok: true,
        state: 'LIVE',
        detail: `Forge LLM active models: ${names}`,
      };
    } catch (err) {
      return {
        ok: false,
        state: 'UNAVAILABLE',
        detail: `Forge LLM unavailable: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  public async chat(request: LlmChatRequest): Promise<LlmChatResult> {
    let models: ModelDetails[];
    try {
      models = await this.ensureModels();
    } catch (err) {
      throw new UnderstudyError('CAPABILITY_UNAVAILABLE', 'Forge LLM is unavailable', {
        detail: err instanceof Error ? err.message : String(err),
        retryable: true,
        cause: err,
      });
    }

    const selected =
      models.find((m) => m.class === request.tier) ??
      models.find((m) => m.class === 'haiku') ??
      models[0];

    if (!selected) {
      throw new UnderstudyError('CAPABILITY_UNAVAILABLE', 'No active Forge LLM model available');
    }

    try {
      const { chat } = await import('@forge/llm');
      const response = await chat({
        model: selected.model,
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
        temperature: request.temperature ?? 0.1,
        max_completion_tokens: request.maxCompletionTokens ?? 1200,
      });

      const firstChoice = response.choices[0];
      const text = extractResponseText(firstChoice?.message?.content);
      const inputTokens = response.usage?.input_tokens ?? 0;
      const outputTokens = response.usage?.output_tokens ?? 0;

      const inputRate = selected.pricing?.inputCreditsPerMillionTokens ?? 1;
      const outputRate = selected.pricing?.outputCreditsPerMillionTokens ?? 3;
      const costUnits = Number(
        ((inputTokens / 1_000_000) * inputRate + (outputTokens / 1_000_000) * outputRate).toFixed(
          6,
        ),
      );

      return {
        text,
        model: selected.model,
        inputTokens,
        outputTokens,
        costUnits,
      };
    } catch (err) {
      throw new UnderstudyError('CAPABILITY_UNAVAILABLE', 'Forge LLM chat request failed', {
        detail: err instanceof Error ? err.message : String(err),
        retryable: true,
        cause: err,
      });
    }
  }
}

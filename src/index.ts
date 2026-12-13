import Resolver from '@forge/resolver';
import { createProductionServices, registerAppResolvers } from './resolvers/appResolvers';
import { dispatchRovoAction } from './rovo/rovoActions';
import {
  handleProductEvent,
  handleQueueConsumerEvent,
  handleScheduledRunwayCheck,
  handleScheduledTruthCheck,
  handleWorkflowGateValidator,
  type ProductEventPayload,
} from './triggers/handlers';

const resolver = registerAppResolvers(new Resolver(), createProductionServices);

export const handler = resolver.getDefinitions();

export const gateValidator = async (event: {
  issue?: { key?: string };
  transition?: { id?: string; from?: { name?: string }; to?: { name?: string } };
}) => {
  const { repo } = createProductionServices();
  return handleWorkflowGateValidator(event, repo);
};

export const productEventHandler = async (event: ProductEventPayload) => {
  const { repo, adapters } = createProductionServices();
  await handleProductEvent(event, repo, adapters);
};

export const scheduledTruthHandler = async () => {
  const { repo, adapters } = createProductionServices();
  await handleScheduledTruthCheck(repo, adapters);
};

export const scheduledRunwayHandler = async () => {
  const { repo, adapters } = createProductionServices();
  await handleScheduledRunwayCheck(repo, adapters);
};

export const scheduledDrillHandler = async () => {
  const { repo, adapters } = createProductionServices();
  await handleScheduledRunwayCheck(repo, adapters);
};

export const queueConsumerHandler = async (event: { body?: Record<string, unknown> }) => {
  const { repo, adapters } = createProductionServices();
  await handleQueueConsumerEvent(event.body ?? {}, repo, adapters);
};

export const rovoActionHandler = async (
  payload: Record<string, unknown>,
  context?: { accountId?: string; extension?: { key?: string } },
) => {
  const { repo, adapters } = createProductionServices();
  const actionKey =
    (typeof payload.actionKey === 'string' && payload.actionKey) ||
    context?.extension?.key ||
    'check-change-safety';
  return dispatchRovoAction({ actionKey, payload, context }, repo, adapters);
};

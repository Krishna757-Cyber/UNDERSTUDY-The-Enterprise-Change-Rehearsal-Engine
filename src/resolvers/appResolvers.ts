import type Resolver from '@forge/resolver';
import { createProductionServices, type ServiceContext } from './resolverHelpers';
import { registerGovernanceResolvers } from './governanceResolvers';
import { registerScenarioResolvers } from './scenarioResolvers';

export type { ServiceContext };
export { createProductionServices };

export function registerAppResolvers(
  resolver: Resolver,
  getServices: () => ServiceContext = createProductionServices,
): Resolver {
  registerScenarioResolvers(resolver, getServices);
  registerGovernanceResolvers(resolver, getServices);
  return resolver;
}

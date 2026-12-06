import {createMemoryOperationsStore} from '../../../apps/web/src/operations-workbench/store.mjs';

const environments = ['development', 'test', 'production'];
const names = {worker:'web', operations:'operations', privateAssets:'private-assets', publicAssets:'public-assets'};
const exactFields = (object, fields) => object && typeof object === 'object' &&
  !Array.isArray(object) && Object.keys(object).length === fields.length &&
  fields.every(field => Object.hasOwn(object, field));

export function validateProfiles(profiles) {
  if (!exactFields(profiles, environments)) throw Error('EXPLICIT_ENVIRONMENTS_REQUIRED');
  for (const environment of environments) {
    const profile = profiles[environment];
    if (!exactFields(profile, [...Object.keys(names), 'driver', 'secretReferences'])) throw Error('UNEXPECTED_CONFIG: ' + environment);
    for (const [field, suffix] of Object.entries(names)) {
      if (profile[field] !== 'dg-' + environment + '-' + suffix) throw Error('FOREIGN_RESOURCE: ' + environment + '.' + field);
    }
    const production = environment === 'production';
    const references = production ? ['protected-environment:DG_RELEASE_CREDENTIAL'] : [];
    if (JSON.stringify(profile.secretReferences) !== JSON.stringify(references)) throw Error('UNEXPECTED_SECRET_OR_REFERENCE: ' + environment + '.secretReferences');
    if (profile.driver !== (production ? 'inventory-only' : 'synthetic-memory')) throw Error('UNEXPECTED_DRIVER: ' + environment + '.driver');
  }
}

// Fixed factory: task profiles cannot supply a cloud adapter or resolve secrets.
export function openTaskStore(profiles, environment) {
  validateProfiles(profiles);
  if (!['development', 'test'].includes(environment)) throw Error('LOCAL_TASK_ENVIRONMENT_REQUIRED');
  return createMemoryOperationsStore();
}

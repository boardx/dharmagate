import {createMonasteryEntry} from '@dg-web/earth/monastery-entry.mjs';
import {sites} from '@dg-web/earth/site-directory-data.mjs';
import {createPracticeApplication} from '@dg-web/practice/application.mjs';
import {createPublicPortalApplication} from '@dg-web/portal-routes.mjs';

export {sites};

const portal = createPublicPortalApplication();
const fallback = {
  async fetch(request) {
    return await portal.fetch(request) ?? new Response(null, {status: 404});
  },
};

export function createWebRuntime(research) {
  const practice = createPracticeApplication({research});
  return createMonasteryEntry({
    async fetch(request) {
      return await practice.fetch(request) ?? await fallback.fetch(request);
    },
  }, {enabled: true});
}

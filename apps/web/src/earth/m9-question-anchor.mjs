import {loadPinnedCitation} from '../evidence-search/citation-locations.mjs';

const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const unavailable = () => ({status:'unavailable'});

// authorizeCard must check the named event, the viewer and the specific sharing
// purpose each time. It returns trusted metadata, never client-supplied links.
export function createM9QuestionAnchors({admission, authorizeCard, store, service}) {
  if (typeof admission !== 'function' || typeof authorizeCard !== 'function')
    throw TypeError('M9_QUESTION_AUTHORIZATION_REQUIRED');

  async function resolve({request, event, card, env, ctx, previous, lang, mode}) {
    if (!identifier(event) || !identifier(card)) return unavailable();
    try {
      const viewer = await admission(request, event, env, ctx);
      if (!viewer?.subject) return unavailable();
      const grant = await authorizeCard({request, event, card, viewer, env, ctx, purpose:'anchored-question'});
      if (grant?.event !== event || grant.card !== card || grant.allowQuestionSharing !== true ||
          !digest(grant.sourceSha256)) return unavailable();

      const room = '/world/events/' + event + '?lang=' + (lang === 'en' ? 'en' : 'zh') + '&view=room&mode=';
      const returnHref = mode === 'light' ? room + 'light#m9-event' : room + '3d#stop-m9-court';
      const anchor = {event, card, kind:grant.kind, sourceSha256:grant.sourceSha256};
      let href;
      if (grant.kind === 'observation' && grant.stop === 'm9-court') {
        anchor.stop = grant.stop;
        href = room + '3d#stop-m9-court';
      } else if (grant.kind === 'passage' && digest(grant.citationKey)) {
        const ref = await loadPinnedCitation(store, grant.citationKey);
        if (!ref || ref.sourceSha256 !== grant.sourceSha256 || !ref.editionId ||
            !ref.version || !ref.segmentId || !digest(ref.segmentSha256)) return unavailable();
        const checked = await service.validateCitation({request, citation:ref});
        if (!checked?.ok || !Object.keys(ref).every(key => checked.citation?.[key] === ref[key])) return unavailable();
        anchor.citationKey = grant.citationKey;
        href = '/resources/search/citation/' + grant.citationKey;
      } else return unavailable();

      if (previous && !Object.keys(anchor).every(key => previous[key] === anchor[key])) return unavailable();
      return {status:'current', anchor, href, returnHref};
    } catch {
      return unavailable();
    }
  }

  return {
    capture: input => resolve({...input, previous:null}),
    reopen: ({anchor, ...input}) => !anchor || anchor.event !== input.event ? unavailable() :
      resolve({...input, card:anchor.card, previous:anchor})
  };
}

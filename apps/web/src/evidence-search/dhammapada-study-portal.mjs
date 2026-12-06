import {createMullerEvidenceAnswer} from './dhammapada-answer.mjs';
import {createSearchStudyBridge} from './private-study-citations.mjs';
import {createPrivateStudyApplication} from '../../../../iterations-20261029/private-study-ui/application.mjs';
import {createPublicPortalApplication} from '../portal-routes.mjs';

// Opt-in host composition. Session, storage and edition-specific public-bookmark
// authorization remain the host's responsibilities. Legacy study items keep their resolvers.
export async function createMullerStudyPortal({evidence,study,allowPublicBookmark}){
  if(study?.enabled!==true)throw Error('Explicit private study host required');
  let search;
  const bridge=createSearchStudyBridge({locations:evidence.citationLocations,allowPublicBookmark,
    readEvidence:input=>search.service.readCitationSegment(input),legacy:study});
  search=await createMullerEvidenceAnswer({...evidence,citationLocations:bridge.locations});
  const privateStudy=createPrivateStudyApplication({...study,resolveCitation:bridge.resolveCitation,readStudySegment:bridge.readStudySegment});
  return createPublicPortalApplication({privateStudy,evidenceSearch:{enabled:true,fetch:request=>search.fetch(request)}});
}

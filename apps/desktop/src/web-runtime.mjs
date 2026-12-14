import {createMonasteryEntry} from '@dg-web/earth/monastery-entry.mjs';
import {sites} from '@dg-web/earth/site-directory-data.mjs';
import {createPracticeApplication} from '@dg-web/practice/application.mjs';
import {createPublicPortalApplication} from '@dg-web/portal-routes.mjs';
import {createFilmLibrary} from '@dg-web/film-library.mjs';
import {filmCatalogue} from '@dg-web/film-catalogue.mjs';
import {createVideoStudyLibrary} from '@dg-web/video-study-library.mjs';
import {videoStudyCatalogue} from '@dg-web/video-study-catalogue.mjs';
import {firstBatch} from '@dg-web/canon-first-batch.mjs';

export {sites, firstBatch};

export const localCatalogueEntries = [
  ...sites.map(site => ({
    id: `site:${site.id}`,
    kind: 'site',
    title: site.name,
    subtitle: `${site.english} · ${site.id}`,
    url: `/monastery/earth/sites/${site.id}`,
    tags: [site.id, site.region, site.walkUrl ? '3d-walk' : ''].filter(Boolean).join(' '),
    summary: `${site.name} (${site.english})，区域：${site.region}`,
  })),
  ...filmCatalogue.map(film => ({
    id: `film:${film.id}`,
    kind: 'film',
    title: film.title,
    subtitle: `${film.year || ''} · ${film.category || '佛教影视'}`.trim(),
    url: `/films?q=${encodeURIComponent(film.title)}`,
    tags: [film.category, film.year, film.recommended ? '推荐' : ''].filter(Boolean).join(' '),
    summary: film.description || '',
  })),
  ...videoStudyCatalogue.map(video => ({
    id: `video:${video.id}`,
    kind: 'video',
    title: video.title,
    subtitle: [video.teacher, video.tradition, video.category].filter(Boolean).join(' · '),
    url: `/videos?q=${encodeURIComponent(video.title)}`,
    tags: [video.tradition, video.category, video.language, video.teacher].filter(Boolean).join(' '),
    summary: video.reason || video.note || '',
  })),
  ...firstBatch.map(item => ({
    id: `canon:${item.id}`,
    kind: 'canon',
    title: item.title,
    subtitle: `${item.id} · ${item.author} · ${item.extent}`,
    url: `/canon/zh?unit=${encodeURIComponent(item.id)}`,
    tags: [item.id, item.category, item.author].filter(Boolean).join(' '),
    summary: `大正藏编号 ${item.id}（${item.category}），${item.author}，${item.extent}。`,
  })),
];

const portal = createPublicPortalApplication({serveShellCss: true});
const films = createFilmLibrary();
const videos = createVideoStudyLibrary();
const fallback = {
  async fetch(request) {
    return await portal.fetch(request)
      ?? await films.fetch(request)
      ?? await videos.fetch(request)
      ?? new Response(null, {status: 404});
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

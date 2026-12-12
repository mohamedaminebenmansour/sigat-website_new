import { Injectable } from '@angular/core';
import { MediaItem } from './media-item.model';

/**
 * SIGAT's own media (no stock): field photos from src/assets/media (each has -768 / -1280 / full WebP)
 * and the Ouled Khalfallah drinking-water film (also the Home hero video).
 * Captions are i18n keys (media_<id>_t / _d).
 *
 * Future evolution: MediaService → HTTP API / CMS; the page only depends on this service.
 */
@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly film: MediaItem = {
    id: 'film', type: 'video', provider: 'local',
    src: 'assets/media/hero/sigat-film-720.mp4',
    poster: 'assets/media/hero/sigat-film-poster.webp',
    category: 'videos', duration: '0:35', titleKey: 'media_film_t', descriptionKey: 'media_film_d'
  };

  private readonly photos: MediaItem[] = [
    { id: 'tower', type: 'image', src: 'assets/media/projects/aep-zaghdoud/cover', category: 'hydraulic', titleKey: 'media_tower_t', descriptionKey: 'media_tower_d' },
    { id: 'team', type: 'image', src: 'assets/media/projects/aep-ouled-khalfallah/1', category: 'projects', titleKey: 'media_team_t', descriptionKey: 'media_team_d' },
    { id: 'valves', type: 'image', src: 'assets/media/projects/aep-hajeb-el-ayoun/8', category: 'hydraulic', titleKey: 'media_valves_t', descriptionKey: 'media_valves_d' },
    { id: 'trench', type: 'image', src: 'assets/media/projects/aep-zaghdoud/3', category: 'construction', titleKey: 'media_trench_t', descriptionKey: 'media_trench_d' },
    { id: 'shaft', type: 'image', src: 'assets/media/projects/aep-sidi-rebah/cover', category: 'construction', titleKey: 'media_shaft_t', descriptionKey: 'media_shaft_d' },
    { id: 'pour', type: 'image', src: 'assets/media/projects/aep-ouled-khalfallah/5', category: 'construction', titleKey: 'media_pour_t', descriptionKey: 'media_pour_d' },
    { id: 'survey', type: 'image', src: 'assets/media/projects/aep-hajeb-el-ayoun/4', category: 'construction', titleKey: 'media_survey_t', descriptionKey: 'media_survey_d' },
    { id: 'crew', type: 'image', src: 'assets/media/projects/aep-msalsel/7', category: 'projects', titleKey: 'media_crew_t', descriptionKey: 'media_crew_d' },
    { id: 'buildings', type: 'image', src: 'assets/media/projects/aep-ouled-khalfallah/9', category: 'projects', titleKey: 'media_buildings_t', descriptionKey: 'media_buildings_d' },
  ];


  getFilm(): MediaItem { return this.film; }

  /** photos: `src` is the base path without the -768 / -1280 / .webp suffix */
  getPhotos(): MediaItem[] { return [...this.photos]; }
}

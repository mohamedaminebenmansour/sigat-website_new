import { Injectable } from '@angular/core';
import { MediaItem } from './media-item.model';

/**
 * SIGAT's own media (no stock): field photos from src/assets/media (each has -768 / -1280 / full WebP)
 * and the Ouled Khalfallah drinking-water film (also the Home hero video).
 * Captions are i18n keys (media_<id>_t / _d).
 * NOTE: projects/aep-ouled-khalfallah/6 carries another company's watermark, so it is left out here.
 *
 * Future evolution: MediaService → HTTP API / CMS; the page only depends on this service.
 */
@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly film: MediaItem = {
    id: 'film', type: 'video', provider: 'local',
    src: 'assets/media/hero/AEP-ouled-khalfallah-01.web.mp4',
    poster: 'assets/media/hero/AEP-ouled-khalfallah-poster.webp',
    category: 'videos', duration: '1:54', titleKey: 'media_film_t', descriptionKey: 'media_film_d'
  };

  private readonly photos: MediaItem[] = [
    { id: 'tower', type: 'image', src: 'assets/media/projects/aep-ouled-khalfallah/7', category: 'hydraulic', titleKey: 'media_tower_t', descriptionKey: 'media_tower_d' },
    { id: 'valves', type: 'image', src: 'assets/media/gallery/20240428-station', category: 'hydraulic', titleKey: 'media_valves_t', descriptionKey: 'media_valves_d' },
    { id: 'trench', type: 'image', src: 'assets/media/gallery/20230618-riprap', category: 'construction', titleKey: 'media_trench_t', descriptionKey: 'media_trench_d' },
    { id: 'shaft', type: 'image', src: 'assets/media/gallery/20231229-pipeline', category: 'construction', titleKey: 'media_shaft_t', descriptionKey: 'media_shaft_d' },
    { id: 'platform', type: 'image', src: 'assets/media/gallery/20231222-pipeline', category: 'construction', titleKey: 'media_platform_t', descriptionKey: 'media_platform_d' },
    { id: 'buildings', type: 'image', src: 'assets/media/projects/aep-ouled-khalfallah/8', category: 'projects', titleKey: 'media_buildings_t', descriptionKey: 'media_buildings_d' },
  ];

  getFilm(): MediaItem { return this.film; }

  /** photos: `src` is the base path without the -768 / -1280 / .webp suffix */
  getPhotos(): MediaItem[] { return [...this.photos]; }
}

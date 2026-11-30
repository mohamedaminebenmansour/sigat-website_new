import { Component, signal } from '@angular/core';
import { HomeHeroComponent } from './sections/home-hero.component';
import { HomeWaterSceneComponent } from './sections/home-water-scene.component';
import { WavePipeComponent } from '../../shared/hydraulics/wave-pipe.component';
import { ValuesImpellerComponent } from '../about/components/values-impeller.component';
import { HomeProjectsComponent } from './sections/home-projects.component';
import { HomeOutfallComponent } from './sections/home-outfall.component';

/**
 * HOME — where SIGAT's water comes from, as a real installation:
 *
 *   hero          — the water rises over the site video
 *   water scene   — the official logo is a living reservoir (variable level,
 *                   pump refill); its drops deliver the figures (buoys);
 *                   the 3D crystal SIGAT letters rise from the waves; the
 *                   story is written on the water
 *   valeurs       — impeller in its tourbillon (values floating in the current)
 *                   -> rising main straight up into the logo's J
 *                   (the impeller + water vortex with the 5 values floating round it;
 *                   the discharge leaves the water ring in a glass pipe up to the J)
 *   realisations, then the outfall: the main discharges into the pool (call to action)
 *
 * The riser x is reported by the water scene (tailX), so the pump section
 * always lines up with the logo's J whatever the screen size.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [HomeHeroComponent, HomeWaterSceneComponent, WavePipeComponent, ValuesImpellerComponent, HomeProjectsComponent, HomeOutfallComponent],
  template: `
    <app-home-hero />
    <app-wave-pipe class="hx-joint" [height]="110" [amplitude]="30" [phase]="0.6" fillAbove="#04294f" fillBelow="#86d0f7" />
    <app-home-water-scene (tailX)="riserX.set($event)" (pump)="pumpOn.set($event)" />
    <app-values-impeller [riserX]="riserX()" [running]="pumpOn()" sectionId="values-home" />
    <!-- the network carries on: the well's water hands over to the projects ("where the water arrives") -->
    <app-wave-pipe class="hx-joint" [height]="110" [amplitude]="28" [phase]="1.7" fillAbove="#8ec8f6" fillBelow="#c9eefc" />
    <app-home-projects />
    <app-home-outfall />
  `
})
export class HomeComponent {
  readonly riserX = signal(0.3)
  /** the pump runs while the logo reservoir is filling (float switches in the scene) */
  readonly pumpOn = signal(true);
}

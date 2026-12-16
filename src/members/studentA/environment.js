import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/**
 * Environment lighting (member A).
 *
 * Loads a real Radiance HDR panorama, converts it to a PMREM-filtered
 * prefiltered environment, and mixes it with the existing directional key
 * light and hemisphere fill. Because scene.environment is sampled in world
 * space, every cube face is lit by the same environment regardless of the
 * character's current gravity frame. The UI toggle exposes the contribution
 * for side-by-side comparison.
 */
export class EnvironmentLighting {
  constructor({ scene, renderer, sun, hemi }) {
    this.scene = scene;
    this.renderer = renderer;
    this.sun = sun;
    this.hemi = hemi;
    this.texture = null;
    this.enabled = false;
    this.failed = false;
    this.baseLights = {
      sun: sun.intensity,
      hemi: hemi.intensity,
    };
  }

  async load(url, onProgress) {
    try {
      const texture = await new Promise((resolve, reject) => {
        new RGBELoader().load(
          url,
          resolve,
          event => {
            if (onProgress && event.total) onProgress(event.loaded / event.total);
          },
          reject,
        );
      });

      const generator = new THREE.PMREMGenerator(this.renderer);
      generator.compileEquirectangularShader();
      const target = generator.fromEquirectangular(texture);
      this.texture = target.texture;
      texture.dispose();
      generator.dispose();

      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.scene.environmentRotation.set(0, Math.PI * 0.6, 0);
      this.setEnabled(true);
      return true;
    } catch (error) {
      this.failed = true;
      this.setEnabled(false);
      console.warn('HDR environment lighting could not be loaded.', error);
      return false;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled && this.texture);
    if (!this.texture) {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
      this.sun.intensity = this.baseLights.sun;
      this.hemi.intensity = this.baseLights.hemi;
      return;
    }

    if (this.enabled) {
      this.scene.environment = this.texture;
      this.scene.environmentIntensity = 0.72;
      // Keep the authored key light and shadow shape, but let the IBL carry
      // most of the ambient fill instead of the double-bright hemisphere.
      this.sun.intensity = this.baseLights.sun * 0.86;
      this.hemi.intensity = this.baseLights.hemi * 0.2;
    } else {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
      this.sun.intensity = this.baseLights.sun;
      this.hemi.intensity = this.baseLights.hemi;
    }
  }

  dispose() {
    this.scene.environment = null;
    this.texture?.dispose();
    this.texture = null;
  }
}

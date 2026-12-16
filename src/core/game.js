import * as THREE from 'three';
import { LEVELS } from '../members/studentB/levels.js';
import { UI } from '../members/studentB/ui.js';
import {
  loadSave,
  persistSave,
  recordWin,
  recordSelectedLevel,
  updateSettings,
  clearProgress,
} from '../members/studentB/storage.js';
import { AudioSystem } from '../members/studentA/audio.js';
import { EnvironmentLighting } from '../members/studentA/environment.js';
import {
  CharacterController,
  createFallbackCharacter,
  loadCharacter,
} from '../members/studentA/character.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { createWorld } from './world.js';

/**
 * Top-level game state machine. It owns the renderer, assets, save record and
 * the transitions between the start screen, active play, pause and result
 * screens. Feature code lives in the studentA/studentB modules.
 */
export class Game {
  constructor() {
    this.state = 'loading';
    this.clock = new THREE.Clock();
    this.levelTime = 0;
    this.timerAccumulator = 0;
    this.currentLevelIndex = 0;
    this.save = null;
    this.world = null;
    this.player = null;
    this.character = null;
    this.environment = null;
    this.audio = null;
    this.input = null;
    this.ui = null;
    this.storageAvailable = true;
    this.usingFallbackCharacter = false;
    this.envProgress = 0;
    this.charProgress = 0;
    this.animate = this.animate.bind(this);
    this.onResize = this.onResize.bind(this);
  }

  async init() {
    this.ui = new UI({
      onBegin: () => this.begin(),
      onResume: () => this.resume(),
      onRestart: () => this.restartLevel(),
      onReplay: () => this.restartLevel(),
      onRetry: () => this.restartLevel(),
      onNextLevel: () => this.nextLevel(),
      onSelectLevel: index => this.startLevel(index),
      onSettingsChange: settings => this.applySettings(settings),
      onClearProgress: () => this.clearProgress(),
    });
    this.ui.showLoading(0);

    const loaded = loadSave();
    this.save = loaded.save;
    this.storageAvailable = loaded.available;
    this.saveRecovered = loaded.repaired;
    this.ui.setStorageAvailable(this.storageAvailable);
    this.ui.setProgress(this.save);
    this.ui.setSettings(this.save.settings);

    this.setupRenderer();
    this.audio = new AudioSystem({
      volume: this.save.settings.volume,
      muted: this.save.settings.muted,
    });
    this.environment = new EnvironmentLighting({
      scene: this.scene,
      renderer: this.renderer,
      sun: this.sun,
      hemi: this.hemi,
    });
    this.input = new Input({
      domElement: this.renderer.domElement,
      onPause: () => this.pause(),
    });
    this.input.disable();

    const base = import.meta.env.BASE_URL;
    const envUrl = `${base}env/studio_small_08_1k.hdr`;
    const modelUrl = `${base}models/RobotExpressive.glb`;

    const envPromise = this.environment.load(envUrl, progress => {
      this.envProgress = Math.max(this.envProgress, progress);
      this.updateLoading();
    }).then(ok => {
      this.envProgress = 1;
      this.updateLoading();
      return ok;
    });
    const charPromise = loadCharacter(modelUrl, progress => {
      this.charProgress = Math.max(this.charProgress, progress);
      this.updateLoading();
    }).then(gltf => {
      this.charProgress = 1;
      this.updateLoading();
      return gltf;
    }).catch(error => {
      console.error('Character asset failed to load.', error);
      this.charProgress = 1;
      this.updateLoading();
      return null;
    });

    const [environmentLoaded, gltf] = await Promise.all([envPromise, charPromise]);
    this.envLoaded = environmentLoaded;

    if (gltf) {
      this.character = new CharacterController({ gltf, scene: this.scene });
    } else {
      this.usingFallbackCharacter = true;
      this.character = createFallbackCharacter(this.scene);
    }

    this.ui.setEnvironmentAvailable(environmentLoaded);
    this.character.setSkeletonVisible(this.save.settings.showSkeleton);
    this.environment.setEnabled(this.save.settings.hdr && environmentLoaded);
    this.audio.setVolume(this.save.settings.volume);
    this.audio.setMuted(this.save.settings.muted);

    this.player = new Player({
      camera: this.camera,
      scene: this.scene,
      character: this.character,
      input: this.input,
      events: {
        onJump: () => this.audio?.jump(),
        onLand: ({ impact }) => this.audio?.land(impact ?? 0),
        onFootstep: () => this.audio?.footstep(),
        onFinish: result => this.finish(result),
      },
    });

    const initialLevel = Math.max(0, Math.min(this.save.lastLevel, this.save.unlockedLevels - 1));
    this.prepareLevel(initialLevel, { menu: true });
    this.ui.setProgress(this.save);
    this.ui.setSettings(this.save.settings);
    this.ui.setEnvironmentAvailable(environmentLoaded);
    this.ui.setStorageAvailable(this.storageAvailable);
    this.ui.showStart();
    if (this.saveRecovered) {
      this.ui.toast('Save data was repaired and reset to a safe state.', 4200);
    } else if (this.usingFallbackCharacter) {
      this.ui.toast('Character rig unavailable; using a simple proxy.', 4200);
    }

    this.ui.setLoading(1, 'Ready');
    window.addEventListener('resize', this.onResize);
    requestAnimationFrame(this.animate);
  }

  setupRenderer() {
    const viewport = document.querySelector('#viewport');
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    viewport.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ab7b0);
    this.scene.fog = new THREE.Fog(0x9ab7b0, 28, 85);
    this.camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 150);

    this.hemi = new THREE.HemisphereLight(0xeaf4e5, 0x506b69, 2.2);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe7bb, 2.8);
    this.sun.position.set(12, 22, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20,
      near: 1,
      far: 60,
    });
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
  }

  updateLoading() {
    if (!this.ui) return;
    const total = (this.envProgress + this.charProgress) * 0.5;
    this.ui.setLoading(total, 'HDR environment · skinned character');
  }

  onResize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  prepareLevel(index, { menu = false } = {}) {
    const safe = Math.max(0, Math.min(LEVELS.length - 1, index));
    const level = LEVELS[safe];
    if (!this.world || this.world.level.id !== level.id) {
      this.world?.dispose();
      this.world = createWorld(this.scene, level);
    }
    this.currentLevelIndex = safe;
    this.player.setWorld(this.world);
    this.levelTime = 0;
    this.timerAccumulator = 0;
    this.ui.setTimer(0);
    this.ui.setCurrentLevel(safe);
    if (menu) {
      this.state = 'start';
      this.input.disable();
      this.ui.setHudVisible(false);
      this.ui.showStart();
    }
  }

  begin() {
    if (this.state !== 'start') return;
    this.startLevel(this.currentLevelIndex);
  }

  startLevel(index) {
    if (!this.player) return;
    if (!Number.isInteger(index) || index < 0 || index >= LEVELS.length) return;
    if (index >= this.save.unlockedLevels) return;
    const level = LEVELS[index];
    this.prepareLevel(index);
    this.state = 'playing';
    this.save = recordSelectedLevel(this.save, index);
    this.persist();
    this.ui.setProgress(this.save);
    this.ui.hideOverlay();
    this.ui.setHudVisible(true);
    this.ui.showBanner(index, level);
    this.ui.setTimer(0);
    this.input.enable({ lock: true });
    this.audio.unlock().catch(() => {});
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.hideOverlay();
    this.ui.setHudVisible(true);
    this.ui.setTimer(this.levelTime);
    this.input.enable({ lock: true });
    this.audio.unlock().catch(() => {});
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.disable();
    this.ui.setHudVisible(false);
    this.ui.showPause();
  }

  restartLevel() {
    if (!this.player) return;
    this.startLevel(this.currentLevelIndex);
  }

  nextLevel() {
    const next = this.currentLevelIndex + 1;
    if (next < LEVELS.length && next < this.save.unlockedLevels) this.startLevel(next);
  }

  finish(result) {
    if (result === 'won') this.win();
    else this.lose();
  }

  win() {
    if (this.state !== 'playing') return;
    const index = this.currentLevelIndex;
    const level = LEVELS[index];
    const time = this.levelTime;
    const result = recordWin(this.save, index, time);
    this.save = result.save;
    const bestTime = this.save.bestTimes[level.id] ?? time;
    const hasNext = index + 1 < LEVELS.length && index + 1 < this.save.unlockedLevels;
    this.state = 'won';
    this.input.disable();
    this.ui.setHudVisible(false);
    this.persist();
    this.ui.setProgress(this.save);
    this.ui.showWin({
      index,
      time,
      bestTime,
      newBest: result.newBest,
      hasNext,
    });
    this.audio.win();
  }

  lose() {
    if (this.state !== 'playing') return;
    this.state = 'lost';
    this.input.disable();
    this.ui.setHudVisible(false);
    this.ui.showLose({ index: this.currentLevelIndex });
    this.audio.lose();
  }

  applySettings(settings) {
    if (!this.save) return;
    this.save = updateSettings(this.save, settings);
    this.audio?.setVolume(settings.volume);
    this.audio?.setMuted(settings.muted);
    this.environment?.setEnabled(settings.hdr);
    this.character?.setSkeletonVisible(settings.showSkeleton);
    this.persist();
    this.ui.setProgress(this.save);
  }

  clearProgress() {
    if (!this.save) return;
    this.save = clearProgress(this.save);
    this.persist();
    this.ui.setSettings(this.save.settings);
    this.ui.setProgress(this.save);
    this.audio?.setVolume(this.save.settings.volume);
    this.audio?.setMuted(this.save.settings.muted);
    this.environment?.setEnabled(this.save.settings.hdr);
    this.character?.setSkeletonVisible(this.save.settings.showSkeleton);
    this.prepareLevel(0, { menu: true });
    this.ui.toast('Progress cleared. Back to the first turn.', 3600);
  }

  persist() {
    const ok = persistSave(this.save);
    if (!ok && this.storageAvailable) {
      this.storageAvailable = false;
      this.ui.setStorageAvailable(false);
    }
    return ok;
  }

  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    this.world?.update(time);

    if (this.state === 'playing') {
      this.levelTime += dt;
      this.timerAccumulator += dt;
      this.player.update(dt);
      if (this.timerAccumulator >= 0.1 && this.state === 'playing') {
        this.ui.setTimer(this.levelTime);
        this.timerAccumulator = 0;
      }
    } else if (this.state === 'start') {
      this.player?.updateIdle(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

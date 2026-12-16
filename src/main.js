import './fonts.css';
import './style.css';
import { Game } from './core/game.js';

const game = new Game();

game.init().catch(error => {
  console.error(error);
  const status = document.querySelector('#loading-status');
  if (status) {
    status.textContent = `Could not start Surface Shift: ${error.message}`;
  }
});

// Inspection hook used by the course demo and browser verification. Gameplay
// still goes through the normal UI and input path; this object is only for
// opening the console and inspecting the live scene, save and character.
if (typeof window !== 'undefined') {
  window.SurfaceShift = Object.freeze({
    get game() { return game; },
    get state() { return game.state; },
    get levelIndex() { return game.currentLevelIndex; },
    get save() { return game.save; },
  });
}

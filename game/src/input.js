// Velocity Apex — keyboard input: held keys for driving, edge-triggered
// actions (nitro, pause, mute, restart) delivered through a queue so the
// game loop never misses a quick tap.

export class Input {
  constructor() {
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.pressed = [];
    this.anyKey = false;
    this.onKeyDown = (e) => {
      if (e.repeat) return;
      this.anyKey = true;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === 'arrowup' || k === 'w') this.up = true;
      else if (k === 'arrowdown' || k === 's') this.down = true;
      else if (k === 'arrowleft' || k === 'a') this.left = true;
      else if (k === 'arrowright' || k === 'd') this.right = true;
      else if (k === 'shift' || k === ' ') this.pressed.push('nitro');
      else if (k === 'enter') this.pressed.push('confirm');
      else if (k === 'p' || k === 'escape') this.pressed.push('pause');
      else if (k === 'm') this.pressed.push('mute');
      else if (k === 'r') this.pressed.push('restart');
    };
    this.onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') this.up = false;
      else if (k === 'arrowdown' || k === 's') this.down = false;
      else if (k === 'arrowleft' || k === 'a') this.left = false;
      else if (k === 'arrowright' || k === 'd') this.right = false;
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  // True while the key is held (driving).
  get driving() {
    return { up: this.up, down: this.down, left: this.left, right: this.right, nitro: false };
  }

  // Drain one queued action, or null.
  take(action) {
    const i = this.pressed.indexOf(action);
    if (i === -1) return false;
    this.pressed.splice(i, 1);
    return true;
  }

  clearQueue() {
    this.pressed.length = 0;
  }
}

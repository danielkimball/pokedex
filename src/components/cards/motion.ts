/** Movement of the card viewer: a sprung row of cards, one of which can be tilted. */

export interface Tilt { x: number; y: number }

const STIFFNESS = 230;
const DAMPING = 27;

/**
 * Drives the carousel outside React. `place` is called for every frame with the
 * position in the row (2.4 is 40% of the way from card 2 to card 3) and the tilt.
 */
export class Carousel {
  position: number;
  private target: number;
  private speed = 0;
  private tilt: Tilt = { x: 0, y: 0 };
  private tiltTarget: Tilt = { x: 0, y: 0 };
  private held = false;
  private frame = 0;
  private last = 0;
  private place: (position: number, tilt: Tilt) => void;

  constructor(start: number, place: (position: number, tilt: Tilt) => void) {
    this.position = this.target = start;
    this.place = place;
  }

  /** Finger is moving the row. */
  drag(position: number): void {
    this.held = true;
    this.position = position;
    this.wake();
  }

  /** Let go: glide to a card. `speed` is in cards per second. */
  settle(target: number, speed = 0): void {
    this.held = false;
    this.target = target;
    this.speed = speed;
    this.wake();
  }

  lean(tilt: Tilt): void {
    this.tiltTarget = tilt;
    this.wake();
  }

  redraw(): void {
    this.place(this.position, this.tilt);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (now: number): void => {
    const dt = Math.min(0.032, (now - this.last) / 1000);
    this.last = now;
    if (!this.held) {
      this.speed += (-STIFFNESS * (this.position - this.target) - DAMPING * this.speed) * dt;
      this.position += this.speed * dt;
      if (Math.abs(this.position - this.target) < 0.0008 && Math.abs(this.speed) < 0.01) {
        this.position = this.target;
        this.speed = 0;
      }
    }
    const ease = 1 - Math.exp(-dt * 14);
    this.tilt = {
      x: this.tilt.x + (this.tiltTarget.x - this.tilt.x) * ease,
      y: this.tilt.y + (this.tiltTarget.y - this.tilt.y) * ease,
    };
    this.place(this.position, this.tilt);
    const resting = !this.held && this.position === this.target
      && Math.abs(this.tilt.x - this.tiltTarget.x) + Math.abs(this.tilt.y - this.tiltTarget.y) < 0.02;
    this.frame = resting ? 0 : requestAnimationFrame(this.step);
  };
}

type MotionEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
export const canFeelTilt = typeof DeviceOrientationEvent !== 'undefined' && 'ontouchstart' in window;

/** Follow the phone's own tilt. Must first be called from a tap on iOS. Resolves to a stop function, or null if refused. */
export async function followPhone(lean: (tilt: Tilt) => void): Promise<(() => void) | null> {
  const ask = (DeviceOrientationEvent as MotionEvent).requestPermission;
  if (ask) {
    const answer = await ask.call(DeviceOrientationEvent).catch(() => 'denied');
    if (answer !== 'granted') return null;
  }
  let rest: Tilt | null = null;
  const listen = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    const now = { x: e.beta, y: e.gamma };
    rest ??= now;
    // However the phone is being held slowly becomes the new level.
    rest = { x: rest.x + (now.x - rest.x) * 0.012, y: rest.y + (now.y - rest.y) * 0.012 };
    const clamp = (v: number) => Math.max(-17, Math.min(17, v));
    lean({ x: clamp((rest.x - now.x) * 0.9), y: clamp((now.y - rest.y) * 0.9) });
  };
  window.addEventListener('deviceorientation', listen);
  return () => {
    window.removeEventListener('deviceorientation', listen);
    lean({ x: 0, y: 0 });
  };
}

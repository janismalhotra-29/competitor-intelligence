export type OrbitItem = { id: string; /** 0 is the inner ring, 2 the outer */ ring: number };

export const RINGS = [0.66, 0.83, 1];
const TURN_MS = 70000;
const STIFFNESS = 55;
const DAMPING = 9.5;
/** Blocks closer than this to the one being dragged give way */
const PERSONAL_SPACE = 150;
/** Dropped further out than this, a competitor is set aside */
const ASIDE_BEYOND = 1.12;

type Mode = 'orbit' | 'drag' | 'aside';
type Body = {
  id: string;
  ring: number;
  element: HTMLElement;
  mode: Mode;
  /** Place on the ring, as a share of a full turn */
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it was put, while dragged or set aside */
  held: { x: number; y: number };
};

/** The most changes come closest. Nothing at all stays on the outer ring. */
export function ringFor(changes: number, most: number): number {
  if (changes === 0) return 2;
  return changes >= most * 0.67 ? 0 : 1;
}

/** Half the width and height of the outer ring. Narrow screens get a tall one. */
export function ringSize(width: number, height: number) {
  const x = Math.min(width * (width < 640 ? 0.33 : 0.34), 500);
  return { x, y: Math.min(height * 0.38, width < 640 ? x * 1.6 : x * 0.46) };
}

/** Shortest way around from one place on the ring to another. */
export function turnTowards(from: number, to: number): number {
  return ((((to - from + 0.5) % 1) + 1) % 1) - 0.5;
}

interface Listeners {
  onMode: (id: string, aside: boolean) => void;
  onDrag: (id: string | null) => void;
}

/** Moves the competitors around the middle. Works on plain elements, so that React doesn't render every frame. */
export class OrbitField {
  private bodies: Body[] = [];
  private size = { x: 0, y: 0 };
  private bounds = { x: 0, y: 0 };
  private turn = 0;
  private frame = 0;
  private last = 0;
  private leaving = false;
  private paused = false;
  private hovering = false;
  private dragged: { body: Body; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null = null;
  private readonly observer: ResizeObserver;

  constructor(
    private readonly host: HTMLElement,
    private readonly tether: SVGLineElement,
    items: OrbitItem[],
    private readonly calm: boolean,
    private readonly listeners: Listeners,
  ) {
    this.resize();
    items.forEach((item, i) => {
      const element = host.querySelector<HTMLElement>(`[data-orbit="${CSS.escape(item.id)}"]`);
      if (!element) return;
      const slot = i / items.length;
      // They arrive from outside the screen, each from its own direction
      const angle = slot * Math.PI * 2;
      const start = calm ? this.place(slot, item.ring) : { x: Math.cos(angle) * window.innerWidth * 0.75, y: Math.sin(angle) * window.innerHeight * 0.75 };
      this.bodies.push({ ...item, element, slot, mode: 'orbit', ...start, vx: 0, vy: 0, held: { x: 0, y: 0 } });
      element.addEventListener('pointerdown', this.handleDown);
      element.addEventListener('pointerenter', this.handleEnter);
      element.addEventListener('pointerleave', this.handleLeave);
    });
    window.addEventListener('pointermove', this.handleMove);
    window.addEventListener('pointerup', this.handleUp);
    window.addEventListener('pointercancel', this.handleUp);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.frame = requestAnimationFrame(this.step);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  setAside(id: string, aside: boolean) {
    const body = this.bodies.find((b) => b.id === id);
    if (!body) return;
    if (aside) {
      const side = body.x < 0 ? -1 : 1;
      const stacked = this.bodies.filter((b) => b.mode === 'aside' && Math.sign(b.held.x) === side).length;
      body.held = this.clamp({ x: side * this.bounds.x, y: this.bounds.y * (stacked * 0.55 - 0.55) });
    }
    body.mode = aside ? 'aside' : 'orbit';
    this.listeners.onMode(id, aside);
  }

  /** Everyone flies off, to make room for the dashboard. */
  leave() {
    this.leaving = true;
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    for (const { element } of this.bodies) {
      element.removeEventListener('pointerdown', this.handleDown);
      element.removeEventListener('pointerenter', this.handleEnter);
      element.removeEventListener('pointerleave', this.handleLeave);
    }
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
    window.removeEventListener('pointercancel', this.handleUp);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    this.size = ringSize(width, height);
    this.bounds = { x: Math.max(0, width / 2 - (width < 640 ? 45 : 85)), y: Math.max(0, height / 2 - 45) };
  }

  private place(slot: number, ring: number) {
    const angle = (slot + this.turn) * Math.PI * 2;
    return { x: Math.cos(angle) * this.size.x * RINGS[ring], y: Math.sin(angle) * this.size.y * RINGS[ring] };
  }

  private clamp({ x, y }: { x: number; y: number }) {
    return { x: Math.min(this.bounds.x, Math.max(-this.bounds.x, x)), y: Math.min(this.bounds.y, Math.max(-this.bounds.y, y)) };
  }

  private targetOf(body: Body) {
    if (this.leaving) {
      const distance = Math.hypot(body.x, body.y) || 1;
      return { x: (body.x / distance) * window.innerWidth, y: (body.y / distance) * window.innerHeight };
    }
    if (body.mode === 'drag') return body.held;
    if (body.mode === 'aside') return this.clamp(body.held);

    const target = this.place(body.slot, body.ring);
    if (this.dragged?.moved) {
      const { x, y } = this.dragged.body;
      const distance = Math.hypot(target.x - x, target.y - y) || 1;
      const push = Math.max(0, PERSONAL_SPACE - distance);
      target.x += ((target.x - x) / distance) * push;
      target.y += ((target.y - y) / distance) * push;
    }
    return target;
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(0.032, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.calm && !this.paused && !this.hovering && !this.dragged) this.turn = (this.turn + (elapsed * 1000) / TURN_MS) % 1;

    // Those still in orbit share the ring evenly, so a gap closes by itself
    const orbiting = this.bodies.filter((b) => b.mode === 'orbit' || (b.mode === 'drag' && !this.dragged?.moved));
    orbiting.forEach((body, i) => {
      body.slot += turnTowards(body.slot, i / orbiting.length) * Math.min(1, elapsed * 3);
    });

    for (const body of this.bodies) {
      const target = this.targetOf(body);
      if (this.calm || body.mode === 'drag') {
        Object.assign(body, target, { vx: 0, vy: 0 });
      } else {
        body.vx += ((target.x - body.x) * STIFFNESS - body.vx * DAMPING) * elapsed;
        body.vy += ((target.y - body.y) * STIFFNESS - body.vy * DAMPING) * elapsed;
        body.x += body.vx * elapsed;
        body.y += body.vy * elapsed;
      }
      // Further down the page means nearer to the viewer
      const depth = Math.max(-1, Math.min(1, body.y / (this.size.y || 1)));
      const scale = (body.mode === 'drag' && this.dragged?.moved ? 1.12 : 1) * (0.94 + depth * 0.14) * (this.host.clientWidth < 640 ? 0.82 : 1);
      body.element.style.transform = `translate(${body.x}px, ${body.y}px) scale(${scale})`;
      body.element.style.zIndex = String(body.mode === 'drag' ? 999 : 100 + Math.round(body.y / 4));
    }

    const held = this.dragged?.moved ? this.dragged.body : null;
    this.tether.style.opacity = held ? '1' : '0';
    if (held) {
      this.tether.setAttribute('x2', String(held.x));
      this.tether.setAttribute('y2', String(held.y));
    }
    this.frame = requestAnimationFrame(this.step);
  };

  private readonly handleEnter = () => {
    this.hovering = true;
  };

  private readonly handleLeave = () => {
    this.hovering = false;
  };

  private readonly handleDown = (event: PointerEvent) => {
    const body = this.bodies.find((b) => b.element === event.currentTarget);
    if (!body || event.button !== 0 || this.leaving) return;
    this.dragged = { body, dx: body.x - event.clientX, dy: body.y - event.clientY, startX: event.clientX, startY: event.clientY, moved: false };
  };

  private readonly handleMove = (event: PointerEvent) => {
    if (!this.dragged) return;
    const { body, dx, dy, startX, startY } = this.dragged;
    if (!this.dragged.moved && Math.hypot(event.clientX - startX, event.clientY - startY) < 6) return;
    if (!this.dragged.moved) {
      this.dragged.moved = true;
      this.listeners.onDrag(body.id);
    }
    body.held = { x: event.clientX + dx, y: event.clientY + dy };
    body.mode = 'drag';
  };

  private readonly handleUp = () => {
    if (!this.dragged) return;
    const { body, moved } = this.dragged;
    this.dragged = null;
    this.hovering = false;
    if (!moved) return;
    const aside = Math.hypot(body.held.x / this.size.x, body.held.y / this.size.y) > ASIDE_BEYOND;
    body.mode = aside ? 'aside' : 'orbit';
    // It rejoins at the nearest place, and the others make room
    if (!aside) {
      body.slot = (Math.atan2(body.y / this.size.y, body.x / this.size.x) / (Math.PI * 2) - this.turn + 2) % 1;
      const angle = (b: Body) => (b.slot + 1) % 1;
      this.bodies.sort((a, b) => angle(a) - angle(b));
    }
    this.listeners.onMode(body.id, aside);
    // After the click that follows a drag, so that letting go doesn't also open it
    setTimeout(() => this.listeners.onDrag(null), 0);
  };
}

// Small effects drawn on top of the board. They never decide anything, so losing one is harmless.
const slotEl = (uid: string) => document.querySelector<HTMLElement>(`[data-slot="${uid}"]`);
const turned = (el: HTMLElement) => !!el.closest('.half.turned');
/** Which way the middle of the table is, in this element's own directions. */
const forward = (el: HTMLElement) => (el.closest('.half.upsidedown') ? 1 : -1);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function lungeSlot(uid: string, speed: number) {
  const el = slotEl(uid);
  if (!el || !speed || calm()) return;
  const d = forward(el) * el.offsetHeight * 0.45;
  el.animate([{ transform: 'none' }, { transform: `translateY(${-d * 0.2}px)`, offset: 0.3 }, { transform: `translateY(${d}px) scale(1.08)`, offset: 0.6 }, { transform: 'none' }], { duration: 480 * speed, easing: 'ease-out' });
}
export function bumpSlot(uid: string, speed: number) {
  const el = slotEl(uid);
  if (!el || !speed || calm()) return;
  el.animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 * speed });
}
export function dropOutSlot(uid: string, speed: number) {
  const el = slotEl(uid);
  if (!el || !speed) return;
  el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: calm() ? 'none' : 'scale(.6) rotate(-10deg)' }], { duration: 560 * speed, fill: 'forwards', easing: 'ease-in' });
}
export function floatText(uid: string, text: string, kind: 'hurt' | 'big' | 'heal', speed: number) {
  const el = slotEl(uid);
  const layer = document.getElementById('fx');
  if (!el || !layer || !speed) return;
  const box = el.getBoundingClientRect();
  const tag = document.createElement('div');
  tag.className = `float ${kind}`;
  tag.textContent = text;
  tag.style.left = `${box.left + box.width / 2}px`;
  tag.style.top = `${box.top + box.height / 2}px`;
  layer.append(tag);
  // Numbers face the player who owns the card.
  const spin = turned(el) ? 'rotate(180deg)' : '';
  const at = (y: number, s: number) => `translate(-50%,-50%) ${spin} translateY(${y}px) scale(${s})`;
  tag.animate([{ transform: at(10, 0.4), opacity: 0 }, { transform: at(-6, 1.25), opacity: 1, offset: 0.2 }, { transform: at(-12, 1), opacity: 1, offset: 0.7 }, { transform: at(-40, 1), opacity: 0 }], { duration: 1200 * speed, easing: 'ease-out' }).onfinish = () => tag.remove();
}

/** Cards glide from where they were to where they are now, whichever part of the table that is. */
export class Flights {
  private last = new Map<string, DOMRect>();
  private scan() {
    const now = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>('[data-fly]').forEach((el) => now.set(el.dataset.fly!, el.getBoundingClientRect()));
    return now;
  }
  update(speed: number) {
    const now = this.scan();
    if (this.last.size && speed && !calm()) {
      let order = 0;
      document.querySelectorAll<HTMLElement>('[data-fly]').forEach((el) => {
        const uid = el.dataset.fly!;
        const to = now.get(uid)!;
        // A card nobody could see before came off the deck.
        const from = this.last.get(uid) ?? (uid.startsWith('pile') ? undefined : document.querySelector(`[data-pile="deck-${uid[0]}"]`)?.getBoundingClientRect());
        if (!from || !to.width) return;
        const sign = turned(el) ? -1 : 1;
        const dx = (from.left + from.width / 2 - to.left - to.width / 2) * sign;
        const dy = (from.top + from.height / 2 - to.top - to.height / 2) * sign;
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        const fresh = !this.last.has(uid);
        el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${Math.min(2.5, from.width / to.width)})`, zIndex: 5 }, { transform: 'none', zIndex: 5 }],
          { duration: 340 * speed, delay: fresh ? Math.min(order++ * 55, 400) * speed : 0, easing: 'cubic-bezier(.2,.9,.3,1.12)', fill: 'backwards' });
        el.dataset.flying = '1';
        const anim = el.getAnimations()[el.getAnimations().length - 1];
        void anim?.finished.then(() => { delete el.dataset.flying; }).catch(() => { delete el.dataset.flying; });
      });
    }
    this.last = now;
  }
}

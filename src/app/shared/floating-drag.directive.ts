import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject, Input, output } from '@angular/core';

export interface DragOffset {
  x: number;
  y: number;
}

@Directive({
  selector: '[appFloatingDrag]',
  exportAs: 'appFloatingDrag',
  host: {
    '(pointermove)': 'move($event)',
    '(pointerup)': 'finish($event)',
    '(pointercancel)': 'finish($event)',
    '(lostpointercapture)': 'finish($event)',
    '(window:resize)': 'keepOnScreen()',
  },
})
export class FloatingDragDirective {
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly document = inject(DOCUMENT);
  private offset: DragOffset = { x: 0, y: 0 };
  private pointer: { id: number; origin: DragOffset; activationPoint: DragOffset | null } | null = null;
  private dragged = false;

  readonly dragOffsetChange = output<DragOffset>();

  @Input()
  set dragOffset(offset: DragOffset | null) {
    this.place(offset ?? { x: 0, y: 0 });
  }

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.keepOnScreen();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.keepOnScreen());
      observer.observe(this.element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  start(event: PointerEvent, clickable = false): void {
    if (event.button !== 0 || this.pointer) return;
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    this.pointer = {
      id: event.pointerId,
      origin: { x: event.clientX - this.offset.x, y: event.clientY - this.offset.y },
      activationPoint: clickable ? { x: event.clientX, y: event.clientY } : null,
    };
    this.dragged = false;
    event.preventDefault();
    handle.focus({ preventScroll: true });
  }

  protected move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer?.id) return;
    const point = this.pointer.activationPoint;
    if (point && !this.dragged && Math.hypot(event.clientX - point.x, event.clientY - point.y) < 6) return;
    this.dragged = true;
    this.place({ x: event.clientX - this.pointer.origin.x, y: event.clientY - this.pointer.origin.y });
  }

  protected finish(event: PointerEvent): void {
    if (event.pointerId !== this.pointer?.id) return;
    if (!this.pointer.activationPoint || this.dragged) this.dragOffsetChange.emit(this.offset);
    this.pointer = null;
  }

  endedWithTap(event: PointerEvent): boolean {
    return this.pointer?.id === event.pointerId && this.pointer.activationPoint !== null && !this.dragged;
  }

  moveByKey(event: KeyboardEvent): void {
    const step = event.shiftKey ? 32 : 8;
    const { x, y } = this.offset;
    switch (event.key) {
      case 'ArrowLeft': this.place({ x: x - step, y }); break;
      case 'ArrowRight': this.place({ x: x + step, y }); break;
      case 'ArrowUp': this.place({ x, y: y - step }); break;
      case 'ArrowDown': this.place({ x, y: y + step }); break;
      case 'Home': this.place({ x: 0, y: 0 }); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.dragOffsetChange.emit(this.offset);
  }

  recenter(): void {
    this.place({ x: 0, y: 0 });
    this.dragOffsetChange.emit(this.offset);
  }

  protected keepOnScreen(): void {
    this.place(this.offset);
  }

  private place(next: DragOffset): void {
    const window = this.document.defaultView;
    if (!window) return;
    const frame = this.document.documentElement;
    const box = this.element.getBoundingClientRect();
    const minX = this.offset.x - box.left;
    const minY = this.offset.y - box.top;
    const maxX = this.offset.x + (frame.clientWidth || window.innerWidth) - box.right;
    const maxY = this.offset.y + (frame.clientHeight || window.innerHeight) - box.bottom;
    this.offset = {
      x: Math.max(minX, Math.min(maxX, next.x)),
      y: Math.max(minY, Math.min(maxY, next.y)),
    };
    this.element.style.translate = `${this.offset.x}px ${this.offset.y}px`;
  }
}

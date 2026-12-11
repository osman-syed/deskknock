// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import { CastFigure, CastFace } from '../../src/renderer/shared/CastFigure';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const frame = (c: HTMLElement) => c.querySelector('img')?.getAttribute('data-frame') ?? null;
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('CastFigure', () => {
  it('injects its CSS once into document.head, not a <style> per instance', () => {
    const { container } = render(<>
      <CastFigure characterId="c01" pose="idle" /><CastFigure characterId="c02" pose="wave" /><CastFigure characterId="c03" pose="coffee" />
    </>);
    expect(container.querySelectorAll('style')).toHaveLength(0);
    const styles = document.head.querySelectorAll('style[data-dk-cast]');
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain('.dk-cast-in');
  });
  it('renders the pose frame', () => {
    const { container } = render(<CastFigure characterId="c01" pose="coffee" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('data-frame')).toBe('coffee');
    expect(img.getAttribute('src')).toBe('dkchar://cast/c01/coffee.webp');
  });
  it('alternates wave frames every 260 ms', () => {
    const { container } = render(<CastFigure characterId="c01" pose="wave" />);
    expect(frame(container)).toBe('wave1');
    tick(260); expect(frame(container)).toBe('wave2');
    tick(260); expect(frame(container)).toBe('wave1');
  });
  it('blinks on idle after a random delay', () => {
    const { container } = render(<CastFigure characterId="c01" pose="idle" rand={() => 0} />);
    tick(2999); expect(frame(container)).toBe('idle');
    tick(1); expect(frame(container)).toBe('blink');
    tick(150); expect(frame(container)).toBe('idle');
    tick(3000); expect(frame(container)).toBe('blink');
  });
  it('does not animate when animate is false', () => {
    const { container } = render(<CastFigure characterId="c01" pose="wave" animate={false} />);
    tick(5000);
    expect(frame(container)).toBe('wave1');
  });
  it('falls back to idle on error, then renders nothing', () => {
    const { container } = render(<CastFigure characterId="c01" pose="coffee" />);
    fireEvent.error(container.querySelector('img')!);
    expect(frame(container)).toBe('idle');
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
  });
  it('restarts the sequence when the pose changes', () => {
    const { container, rerender } = render(<CastFigure characterId="c01" pose="wave" />);
    tick(260); expect(frame(container)).toBe('wave2');
    rerender(<CastFigure characterId="c01" pose="coffee" />);
    expect(frame(container)).toBe('coffee');
    rerender(<CastFigure characterId="c01" pose="wave" />);
    expect(frame(container)).toBe('wave1');
  });
  it('clears timers on unmount', () => {
    const { unmount } = render(<CastFigure characterId="c01" pose="wave" />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('lean rotates the wrapper', () => {
    const { container } = render(<CastFigure characterId="c01" pose="idle" lean />);
    expect((container.querySelector('.dk-cast') as HTMLElement).style.transform).toBe('rotate(-90deg)');
  });
});

describe('CastFace', () => {
  it('renders face64.png at the given size', () => {
    const { container } = render(<CastFace characterId="c01" size={32} />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toMatch(/\/face64\.png$/);
    expect(img.getAttribute('width')).toBe('32');
  });
});

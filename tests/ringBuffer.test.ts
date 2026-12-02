import { describe, expect, it } from 'vitest';
import { RingBuffer } from '@core/ringBuffer';

describe('RingBuffer', () => {
  it('keeps insertion order below capacity', () => {
    const r = new RingBuffer<number>(3);
    r.push(1);
    r.push(2);
    expect(r.toArray()).toEqual([1, 2]);
    expect(r.size).toBe(2);
  });
  it('drops the oldest items past capacity', () => {
    const r = new RingBuffer<number>(3);
    for (let i = 1; i <= 7; i++) r.push(i);
    expect(r.toArray()).toEqual([5, 6, 7]);
    expect(r.size).toBe(3);
  });
  it('handles the 5000-line log capacity', () => {
    const r = new RingBuffer<number>(5000);
    for (let i = 0; i < 12_345; i++) r.push(i);
    const a = r.toArray();
    expect(a.length).toBe(5000);
    expect(a[0]).toBe(7345);
    expect(a[4999]).toBe(12_344);
  });
  it('clears', () => {
    const r = new RingBuffer<number>(2);
    r.push(1);
    r.clear();
    expect(r.toArray()).toEqual([]);
    r.push(9);
    expect(r.toArray()).toEqual([9]);
  });
  it('rejects bad capacity', () => {
    expect(() => new RingBuffer(0)).toThrow();
  });
});

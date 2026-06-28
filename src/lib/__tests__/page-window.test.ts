import { pageWindow } from '@/lib/page-window';

describe('pageWindow', () => {
  it('shows all when few pages', () => {
    expect(pageWindow(0, 3)).toEqual([1, 2, 3]);
  });
  it('first window with trailing ellipsis + last', () => {
    expect(pageWindow(0, 84)).toEqual([1, 2, 3, 'ellipsis', 84]);
  });
  it('middle window with both ellipses', () => {
    expect(pageWindow(40, 84)).toEqual([1, 'ellipsis', 41, 'ellipsis', 84]);
  });
  it('last window', () => {
    expect(pageWindow(83, 84)).toEqual([1, 'ellipsis', 82, 83, 84]);
  });
});

import {
  emptyWaypoints,
  setWaypoint,
  setActiveWaypoint,
  applyToActive,
  swapWaypoints,
  bothSet,
} from '@/lib/waypoints';

const wp = (label: string) => ({ label, lng: -122, lat: 37 });

describe('waypoints', () => {
  it('starts empty with A active', () => {
    expect(emptyWaypoints.A).toBeNull();
    expect(emptyWaypoints.B).toBeNull();
    expect(emptyWaypoints.active).toBe('A');
  });
  it('setWaypoint sets the named slot', () => {
    const s = setWaypoint(emptyWaypoints, 'B', wp('dest'));
    expect(s.B?.label).toBe('dest');
    expect(s.A).toBeNull();
  });
  it('applyToActive fills the active slot', () => {
    const s = applyToActive(setActiveWaypoint(emptyWaypoints, 'B'), wp('here'));
    expect(s.B?.label).toBe('here');
    expect(s.A).toBeNull();
  });
  it('swap exchanges A and B', () => {
    let s = setWaypoint(emptyWaypoints, 'A', wp('a'));
    s = setWaypoint(s, 'B', wp('b'));
    const sw = swapWaypoints(s);
    expect(sw.A?.label).toBe('b');
    expect(sw.B?.label).toBe('a');
  });
  it('bothSet only when A and B present', () => {
    expect(bothSet(emptyWaypoints)).toBe(false);
    const s = setWaypoint(setWaypoint(emptyWaypoints, 'A', wp('a')), 'B', wp('b'));
    expect(bothSet(s)).toBe(true);
  });
});

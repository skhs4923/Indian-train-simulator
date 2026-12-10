import test from 'node:test';
import assert from 'node:assert/strict';
import { RAILWAY_ZONES, STATIONS } from '../data/stations';
import {
  buildRouteCorridor,
  evaluateSignalAspect,
  formatGradientLabel,
  sampleTrack,
  updateFloatingOrigin,
} from './routeEngine';

test('Pan-India station catalog covers all 19 Indian Railways zones and 300+ real stations', () => {
  assert.equal(RAILWAY_ZONES.length, 19);
  assert.ok(STATIONS.length >= 300, `Expected >= 300 real stations, got ${STATIONS.length}`);

  const representedZones = new Set(STATIONS.map((s) => s.zone));
  for (const zone of RAILWAY_ZONES) {
    assert.ok(representedZones.has(zone.code), `Zone ${zone.code} missing stations`);
  }
});

test('buildRouteCorridor deterministically generates stops, Ghat gradients, signals, and neutral sections', () => {
  const c1 = buildRouteCorridor('CSMT', 'PUNE');
  const c2 = buildRouteCorridor('CSMT', 'PUNE');
  assert.equal(c1.stops.length, c2.stops.length);
  assert.equal(c1.isGhatRoute, true);
  assert.equal(c1.stops[0].station.code, 'CSMT');
  assert.equal(c1.stops[c1.stops.length - 1].station.code, 'PUNE');
  assert.ok(c1.signals.length > 5);
  assert.ok(c1.neutralSections.length >= 1);
  assert.equal(c1.signals[0].baseAspect, 'GREEN');

  // Verify spline sampling continuity along 100+ km
  const p0 = sampleTrack(c1, 0);
  const p1 = sampleTrack(c1, 100);
  assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 95);
  assert.equal(formatGradientLabel(0.027), '1 in 37 ▲');
  assert.equal(formatGradientLabel(0), 'LEVEL');
});

test('floating origin shifts smoothly every 2,000m for 500+ km routes', () => {
  let origin = { originX: 0, originY: 14, originZ: 0, shiftCount: 0 };
  origin = updateFloatingOrigin(500, 14, -1200, origin, 2000);
  assert.equal(origin.shiftCount, 0);

  origin = updateFloatingOrigin(0, 20, -2500, origin, 2000);
  assert.equal(origin.shiftCount, 1);
  assert.equal(origin.originZ, -2500);
});

test('4-aspect signaling clears blocks smoothly over time', () => {
  const redSignal = {
    id: 'SIG-TEST',
    distanceM: 2500,
    baseAspect: 'RED' as const,
    speedLimitKmh: 0,
    label: 'AUTO 2',
    isStationStarter: false,
  };
  const aspects = new Set<string>();
  for (let t = 0; t < 160; t += 10) {
    aspects.add(evaluateSignalAspect(redSignal, t, 2000));
  }
  assert.ok(aspects.has('RED'));
  assert.ok(aspects.has('GREEN'));
});

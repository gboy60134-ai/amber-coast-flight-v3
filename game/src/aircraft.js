// Flight model: a forgiving arcade aeroplane with real consequences —
// throttle, drag, lift, stall, banked turns, wind drift, fuel burn, boost,
// gear drag, ground roll, and damage when the arrival is not gentle.

import { onRunway, terrainHeight, windAt } from "./world.js";

export const LIMITS = {
  stallKnots: 55, rotateKnots: 68, maxKnots: 235, ceiling: 1150,
  gentleSink: 4.2, hardSink: 8.5,
};

export function newAircraft(course) {
  return {
    x: 0, z: -330, altitude: 0,
    heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: course.fuel, damage: 0,
    gearDown: true, airborne: false, crashed: false, landed: false,
    boostHeat: 0, propAngle: 0, groundRoll: 0,
  };
}

export function stepAircraft(plane, controls, course, seconds, dt) {
  const events = [];
  if (plane.crashed) return events;
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (controls.throttleSet !== null && controls.throttleSet !== undefined) {
    plane.throttle = clamp(controls.throttleSet, 0, 1);
  }
  const boosting = controls.boost && plane.fuel > 0 && plane.airborne;
  plane.boostHeat = clamp(plane.boostHeat + (boosting ? dt * 0.35 : -dt * 0.5), 0, 1);
  const burn = (0.1 + plane.throttle * 0.45 + (boosting ? 1.6 : 0)) * dt;
  plane.fuel = Math.max(0, plane.fuel - burn);
  const power = plane.fuel > 0 ? plane.throttle : 0;

  const targetBank = controls.roll * 0.95;
  plane.bank += (targetBank - plane.bank) * Math.min(1, dt * 3.2);
  const authority = clamp(plane.speed / 110, 0.25, 1);
  plane.pitch = clamp(plane.pitch + controls.pitch * dt * 0.5 * authority, -0.5, 0.48);
  if (!controls.pitch) plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 0.7);

  const drag = 0.00062 * plane.speed * plane.speed
    + (plane.gearDown ? 0.00018 * plane.speed * plane.speed : 0)
    + Math.abs(plane.bank) * 1.4 + Math.max(0, plane.pitch) * 4;
  const thrust = power * 24 + (boosting ? 16 : 0);
  const gravityAlongPath = -Math.sin(plane.pitch) * 14;
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlongPath) * dt, 0, LIMITS.maxKnots);
  if (controls.brake) plane.speed = Math.max(0, plane.speed - dt * (plane.airborne ? 16 : 42));
  plane.propAngle += dt * (6 + plane.throttle * 46);

  const wind = windAt(course, seconds, plane.altitude);
  if (plane.airborne) {
    plane.heading = wrapAngle(plane.heading + Math.tan(plane.bank) * dt * clamp(plane.speed / 150, 0.35, 1.15));
    const lift = clamp((plane.speed - LIMITS.stallKnots) / 60, -1, 1.4);
    const climb = clamp(Math.sin(plane.pitch) * plane.speed * 0.4, -24, 24) * Math.max(0.15, lift)
      - (plane.speed < LIMITS.stallKnots ? (LIMITS.stallKnots - plane.speed) * 0.22 : 0);
    plane.verticalSpeed += (climb - plane.verticalSpeed) * Math.min(1, dt * 2.4);
    plane.altitude += plane.verticalSpeed * dt;
    const metresPerSecond = plane.speed * 0.514;
    plane.x += (Math.sin(plane.heading) * metresPerSecond + wind.east) * dt;
    plane.z += (Math.cos(plane.heading) * metresPerSecond + wind.north) * dt;
    if (plane.speed < LIMITS.stallKnots && plane.altitude > 25) events.push("stall");
    const ground = terrainHeight(course, plane.x, plane.z);
    if (plane.altitude <= ground + 0.5) {
      plane.altitude = ground;
      const sink = -plane.verticalSpeed;
      const aligned = Math.abs(wrapAngle(plane.heading)) < 0.35 || Math.abs(Math.abs(wrapAngle(plane.heading)) - Math.PI) < 0.35;
      if (onRunway(plane.x, plane.z) && plane.gearDown && sink < LIMITS.hardSink && aligned) {
        plane.airborne = false;
        plane.landed = true;
        plane.damage += sink > LIMITS.gentleSink ? 12 : 0;
        events.push(sink > LIMITS.gentleSink ? "hard-landing" : "touchdown");
      } else if (onRunway(plane.x, plane.z) && !plane.gearDown) {
        plane.crashed = true; plane.damage = 100; events.push("belly-landing");
      } else {
        plane.crashed = true; plane.damage = 100; events.push("crash");
      }
      plane.verticalSpeed = 0;
    }
    if (plane.altitude > LIMITS.ceiling) {
      plane.altitude = LIMITS.ceiling;
      plane.verticalSpeed = Math.min(plane.verticalSpeed, 0);
      events.push("ceiling");
    }
  } else {
    // Ground roll: steer with rudder, rotate only with flying speed.
    plane.heading = wrapAngle(plane.heading + controls.roll * dt * clamp(plane.speed / 60, 0, 0.5));
    const metresPerSecond = plane.speed * 0.514;
    plane.x += Math.sin(plane.heading) * metresPerSecond * dt;
    plane.z += Math.cos(plane.heading) * metresPerSecond * dt;
    plane.groundRoll += metresPerSecond * dt;
    plane.altitude = terrainHeight(course, plane.x, plane.z);
    if (plane.speed >= LIMITS.rotateKnots && controls.pitch > 0.15) {
      plane.airborne = true;
      plane.landed = false;
      plane.altitude += 1.5;
      plane.verticalSpeed = 3;
      events.push("liftoff");
    }
    if (!onRunway(plane.x, plane.z) && plane.speed > 46) {
      plane.damage += dt * 9;
      if (plane.damage > 55) { plane.crashed = true; events.push("crash"); }
      else events.push("rough-ground");
    }
  }
  return events;
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function headingDegrees(plane) {
  const degrees = Math.round((plane.heading * 180) / Math.PI) % 360;
  return (degrees + 360) % 360;
}

export function compassPoint(degrees) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(degrees / 45) % 8];
}

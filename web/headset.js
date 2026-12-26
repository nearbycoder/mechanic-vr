import { openSession } from '../vendor/blood-xr/host/xr/session.js';
import { createXRInput } from '../vendor/blood-xr/host/xr/input.js';
import { createQuality } from '../vendor/blood-xr/host/xr/adapt.js';
import * as abi from '../vendor/blood-xr/host/abi.js';
import { Tablet } from './tablet.js';
import { clamp } from './graphics.js';
import { parts } from './jobs.js';
import { HandWork } from './hands.js';
import { Coach } from './coach.js';

const side = (h) => 64 + h * 24;
const pedals = new Set(['@gas', '@brake', '@left', '@right']);
const blank = () => ({ held: false, grab: false, bits: 0, cmd: '', contact: false });

export async function startHeadset({ app, r, onEnd, onVisibility, step, fail }) {
  const { x } = app.sim;
  let last = 0;
  let device = null;
  const xr = await openSession({
    mode: 'immersive-vr',
    wants: x.wants,
    targetHz: x.targetHz,
    renderer: r,
    onEnd: () => {
      if (device) onEnd();
    },
    onVisibility: (visible) => {
      last = 0;
      onVisibility?.(visible);
    },
  });
  if (xr.ended) throw Error('The session ended before it could start.');
  const input = createXRInput(xr.session, xr.space, xr);
  const quality = createQuality(xr, r);
  if (app.saves.prefs.quality) quality.use(app.saves.prefs.quality, x.targetHz);
  const tablet = new Tablet(app, r);
  const hands = [blank(), blank()];
  const work = new HandWork(app, (h, value, ms) => {
    active = h;
    input.pulse(h, value, ms);
  });
  const coach = new Coach(app, r, work);
  // Grades, the bleeder and the meter's dial are pushed, not gripped. A
  // finger that only passes over one of them does not stay long enough.
  const touchable = (view, k) => (view === 15 ? k >= 224 && k < 229 : view === 16 && k >= 239 && k < 243);
  function touch(hand, name, hit, dt) {
    if (hit?.bolt !== hand.over) {
      hand.over = hit?.bolt;
      hand.stay = 0;
      return;
    }
    if (!hit || hand.stay > 0.11) return;
    hand.stay += dt;
    if (hand.stay > 0.11) app.stageInput(hit, name);
  }
  let active = 1;
  let usingThrottle = false;
  let moving = false;
  function controls(dt) {
    const m = app.sim.meter;
    work.step();
    const near = work.on && !!m[199];
    if (moving && !app.preview) {
      // World-space grip motion and tablet controls share one transform.
      app.pose[0] = m[59];
      app.pose[1] = m[60] - m[45] * m[55];
      app.pose[2] = m[61];
      app.pose[3] = m[54];
      if (!m[127] && app.page === 'views') app.redraw();
    }
    moving = !!m[127];
    const pressed = new Set();
    const drive = app.s.view === 7,
      dyno = app.s.view === 6;
    const seated = work.on && drive && !!(app.s.settings & 2048) && !(app.s.settings & 128);
    let lever = false;
    let throttle = 0,
      brake = 0,
      steer = 0;
    for (let h = 0; h < 2; h++) {
      const offset = side(h),
        hand = hands[h],
        name = 'xr' + h;
      const live = m[offset + 4] > 0;
      const contact = live && !!m[125 + h];
      if (contact && !hand.contact && !near) input.pulse(h, 0.14, 19);
      hand.contact = contact;
      const pad = m[offset] >= 0 && m[offset + 1] >= 0;
      const value = live ? m[offset + 5] : 0;
      const held = value > (hand.held ? 0.36 : 0.56),
        grab = live && m[offset + 6] > (hand.grab ? 0.36 : 0.55);
      const bits = live ? m[offset + 7] : 0,
        edge = bits & ~hand.bits;
      const uv = tablet.hit(m[offset], m[offset + 1]);
      const down = held && !hand.held,
        gripping = grab && !hand.grab;
      if (work.on) {
        // A or X brings the cart back beside the seat. The tablet is on B or Y.
        if (edge & 8 && !drive) {
          if (app.s.active && app.s.view > 4) app.station(2, app.s.view);
          else app.station(3);
        }
        if (edge & 8 && drive) {
          if (m[13]) work.dash(0);
          else work.showPad();
        }
      } else if (edge & 16 || edge & 32) {
        app.station(0);
        tablet.invalidate(true);
      }
      if (work.on) {
        // Handled above.
      } else if (edge & 8 && h === 1 && drive) app.station(1);
      else if (edge & 8 && !drive && !dyno) {
        if (h === 0) app.station(2, app.s.view >= 14 ? app.s.view : 12);
        else app.station(1);
      }
      const { view } = app.s,
        key = m[offset + 3];
      const poking = work.on && contact && !pad && touchable(view, key);
      touch(hand, name, poking ? { part: m[offset + 2], bolt: key } : null, dt);
      if ((gripping || down) && !poking) {
        active = h;
        hand.cmd = uv;
        if (m[offset + 12] === 0 && pad && down) {
          if (uv && !pedals.has(uv)) {
            input.pulse(h, 0.24, 25);
            tablet.press(uv);
          }
        } else if (near) {
          // Guided work is physical. Choosing a part by pointing is only
          // for a player who has turned the instructor off.
          const part = m[offset + 2] | 0;
          if (app.s.view === 13) {
            // The trigger runs the gun, and the panel shows where it landed.
            if (down && m[196] === h && work.held === app.s.selectedTool) {
              app.sim.run('TOOL', work.held);
              app.sweep = { source: name, last: -1, sound: -1000 };
              hand.cmd = '@spray';
            }
          } else if (down && !pad && !(app.s.settings & 1) && part < parts.length && part !== app.s.selected)
            app.stageInput({ part, bolt: 255 }, name);
        } else if (!pad && app.s.view === 16) {
          if (app.stageInput({ part: m[offset + 2], bolt: m[offset + 3] }, name)) hand.cmd = '@probe';
        } else if (!pad && app.s.view === 15) {
          if (app.stageInput({ part: m[offset + 2], bolt: m[offset + 3] }, name)) hand.cmd = '@valve';
        } else if (!pad && app.s.view === 14 && m[offset + 3] === 221) {
          hand.cmd = '@crank';
        } else if (!pad && dyno && m[offset + 3] >= 96 && m[offset + 3] <= 196) {
          hand.cmd = '@lever';
          input.pulse(h, 0.24, 25);
        } else if (!pad && !drive && !dyno && !m[offset + 12]) {
          const part = m[offset + 2] | 0,
            bolt = m[offset + 3] | 0;
          // A squeeze alone can turn a part over for inspection. Never spend
          // money or launch a bench operation just by holding the part.
          const grabPart = m[offset + 22] && ['PULL', 'SEAT'].includes(app.step());
          if (part < parts.length && (down || grabPart)) app.stageInput({ part, bolt }, name);
        }
      }
      const releaseTool = !held && hand.held && grab && app.stroke?.source === name && app.stroke.bolt < 6;
      if (near) hand.cmd = held || grab ? hand.cmd : '';
      else if ((!held && !grab) || !live || releaseTool) {
        if (hand.held || hand.grab)
          app.release(
            name,
            !live,
            (app.cable || app.probes.held.has(name)) && !pad
              ? { part: m[offset + 2] | 0, bolt: m[offset + 3] | 0 }
              : null,
          );
        hand.cmd = '';
      }
      if ((held || grab) && pedals.has(hand.cmd)) pressed.add(hand.cmd);
      if (app.s.view === 16 && hand.cmd === '@probe' && !pad)
        app.probes.move(
          name,
          m.subarray(offset + 15, offset + 18),
          m.subarray(offset + 18, offset + 21),
          contact,
        );
      if (app.s.view === 15 && hand.cmd === '@valve')
        app.fluid.move(pad ? null : { part: m[offset + 2], bolt: m[offset + 3] }, name);
      if (app.s.view === 14 && hand.cmd === '@crank' && !pad && m[offset + 3] === 221)
        app.handwheel(m[offset + 2]);
      if (dyno && hand.cmd === '@lever') {
        lever = true;
        const n = m[offset + 3] - 96;
        if (!pad && n >= 0 && n <= 100) app.setLever(n);
      }
      if (app.sweep?.source === name) {
        if (!held) app.release(name);
        else app.brush(!pad && live ? { part: m[offset + 2] | 0, bolt: m[offset + 3] | 0 } : null, name);
      }
      if (app.stroke?.source === name) app.motion(m[offset + 10], m[offset + 11]);
      if (live && !pad && !hand.cmd) {
        // With bare hands the grip on the wheel is the pedal. Letting go slows
        // the car, so nobody has to pinch and steer at the same time.
        if (seated && m[offset + 14]) {
          if (m[245] > 0) throttle = 88;
          else if (m[28]) brake = 45;
        } else {
          if (h === 1) throttle = value * 100;
          if (h === 0) brake = value * 100;
        }
        if (Math.abs(m[offset + 8]) > Math.abs(steer)) steer = m[offset + 8];
      }
      hand.held = held;
      hand.grab = grab;
      hand.bits = bits;
    }
    if (!m[13] && drive) {
      // The two grip positions are in the rig's world frame. A higher
      // left hand tilts the wheel clockwise. Releasing either grip returns
      // control to the sticks. A pinch remains a pedal on tracked hands.
      if (seated) {
        if (m[245] > 0) steer = m[244];
      } else if (hands[0].grab && hands[1].grab && m[68] && m[92] && !m[78] && !m[102]) {
        const tilt = Math.atan2(m[80] - m[104], Math.max(0.16, Math.abs(m[103] - m[79])));
        steer = clamp(tilt * 1.32, -1, 1);
      }
      app.fuel(
        pressed.has('@gas') ? 90 : throttle,
        pressed.has('@left')
          ? -95
          : pressed.has('@right')
            ? 95
            : Math.abs(steer) < (seated ? 0.02 : 0.135)
              ? 0
              : steer * 100,
        pressed.has('@brake') ? 100 : brake,
      );
    } else if (!m[13] && dyno) {
      if (lever) usingThrottle = false;
      else if (throttle > 7 || brake > 7 || usingThrottle) {
        usingThrottle = throttle > 7 || brake > 7;
        app.throttle = clamp(Math.round(throttle - brake), 0, 100);
        app.fuel(app.throttle, 0, 0);
      }
    } else usingThrottle = false;
  }
  function tick(now, frame) {
    if (xr.ended) return;
    const pose = frame.getViewerPose(xr.space);
    if (!pose) {
      last = 0;
      xr.session.requestAnimationFrame(tick);
      return;
    }
    try {
      input.write(frame, pose, x.input);
      // Timed work can finish in step(), before Blood sends the release.
      // Losing both poses must never count as a guided short press.
      const source = app.stroke?.source;
      if (source === 'xr0' || source === 'xr1') {
        const at = abi.IN_HANDS + (source === 'xr0' ? 0 : abi.HAND_STRIDE);
        if (
          x.input[at + abi.HAND_KIND] === abi.HAND_CONTROLLER &&
          !(x.input[at + abi.HAND_TRACKED] & (abi.TRACKED_GRIP | abi.TRACKED_AIM))
        )
          app.release(source, true);
      }
      const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
      last = now;
      step(now, dt);
      const reading = app.sim.meter[112] === 1;
      // Refresh hit targets before the first ray or finger on recall. While
      // stowed, even a live drive needs no tablet layout or texture upload.
      if (reading && !quality.reading) {
        tablet.invalidate();
        tablet.draw(now);
      }
      controls(dt);
      coach.step(now);
      if (reading) tablet.draw(now);
      quality.reading = reading;
      quality.update(now, pose);
      r.drawXR(x, frame, pose);
      xr.session.requestAnimationFrame(tick);
    } catch (error) {
      xr.end().catch(() => {});
      fail(error);
    }
  }
  tablet.draw(0);
  device = {
    xr,
    quality,
    work,
    coach,
    ready() {
      if (!app.saves.prefs.trained && !(app.s.settings & 4096)) coach.begin();
    },
    lesson(op) {
      if (op === 'lesson') coach.begin();
      else if (op === 'skip') coach.end(false);
      else coach.repeat();
      work.pad = false;
      if (app.page === 'lesson') app.go('service');
    },
    invalidate: (reset) => tablet.invalidate(reset),
    pulse: (value, ms) => input.pulse(active, value, ms),
    close() {
      if (coach.lesson && app.saves.aside) {
        app.cancelStroke();
        app.saves.bringBack();
      }
      input.clear(x.input);
      app.save();
    },
  };
  xr.session.requestAnimationFrame(tick);
  return device;
}

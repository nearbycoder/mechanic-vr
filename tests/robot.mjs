// A robot player for the hands-first bay. It knows no part names and no menu
// commands: it goes where the instructor's marker points and makes the
// motion the ghost glove shows, through the poses and buttons of an emulated
// headset. If a marker is wrong or out of reach, the robot gets stuck.
export const robot = () => {
  const still = [0, 0, 0, 1];
  const len = (a) => Math.hypot(...a);
  const add = (a, b, k = 1) => a.map((n, i) => n + b[i] * k);
  const sub = (a, b) => add(a, b, -1);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => a.map((n) => n / (len(a) || 1));
  const spin = (p, axis, a) => {
    const c = Math.cos(a),
      s = Math.sin(a),
      d = p.reduce((n, v, i) => n + v * axis[i], 0),
      x = cross(axis, p);
    return p.map((v, i) => v * c + x[i] * s + axis[i] * d * (1 - c));
  };
  const bot = {
    log: [],
    hands: [leftHand, rightHand],
    get m() {
      return app.sim.meter;
    },
    at(i) {
      return [...this.m.slice(i, i + 3)];
    },
    get head() {
      return this.at(114);
    },
    get target() {
      return this.at(214);
    },
    palm(h) {
      return this.at(79 + h * 24);
    },
    async frames(n = 1) {
      for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
    },
    async until(fn, what, limit = 420) {
      for (let i = 0; i < limit; i++) {
        if (fn()) return;
        await this.frames();
      }
      throw Error('Timed out: ' + what + ' ' + JSON.stringify(this.state()));
    },
    state() {
      const { m } = this;
      return {
        id: coach.id,
        phase: coach.phase,
        note: coach.note,
        step: app.s.nextStep,
        tool: m[195],
        bolt: m[197],
        holds: [m[212], m[213]],
        target: this.target,
        head: this.head,
        palms: [this.palm(0), this.palm(1)],
        progress: app.stroke?.progress,
        refuse: work.refused,
      };
    },
    /** Yaw between the room and the world, from the head in both. */
    get yaw() {
      const q = headset.quaternion;
      const x = -2 * (q.x * q.z + q.w * q.y),
        z = -(1 - 2 * (q.x * q.x + q.y * q.y));
      return Math.atan2(-this.m[117], -this.m[119]) - Math.atan2(-x, -z);
    },
    room(p) {
      const d = sub(p, this.head),
        a = -this.yaw;
      const { x, y, z } = headset.position;
      return [
        x + d[0] * Math.cos(a) + d[2] * Math.sin(a),
        y + d[1],
        z - d[0] * Math.sin(a) + d[2] * Math.cos(a),
      ];
    },
    /** Move a hand so that its palm, or anything rigid with it, gets there. */
    async move(h, goal, { from = () => this.palm(h), steps = 10, slack = 0.006 } = {}) {
      const hand = this.hands[h];
      for (let round = 0; round < 6; round++) {
        const want = typeof goal === 'function' ? goal() : goal;
        const step = sub(this.room(want), this.room(from()));
        if (len(step) < slack) return;
        const p = [hand.position.x, hand.position.y, hand.position.z];
        const n = Math.max(2, Math.min(round ? 4 : steps, Math.ceil(len(step) / 0.02)));
        for (let i = 1; i <= n; i++) {
          hand.position.set(...add(p, step, i / n));
          await this.frames();
        }
        await this.frames(2);
      }
    },
    close(h, on = 1) {
      if (isHand) this.hands[h].updatePinchValue(on);
      else this.hands[h].updateButtonValue('squeeze', on);
    },
    pull(h, on = 1) {
      if (isHand) this.hands[h].updatePinchValue(on);
      else this.hands[h].updateButtonValue('trigger', on);
    },
    async open(h) {
      this.close(h, 0);
      if (isHand) {
        this.hands[h].poseId = 'default';
        this.flat = h;
      }
      await this.frames(isHand ? 45 : 4);
      this.flat = -1;
    },
    async rest(h) {
      const q = this.head,
        a = this.yaw,
        side = h ? 0.2 : -0.2;
      await this.move(
        h,
        [
          q[0] + side * Math.cos(a) - 0.25 * Math.sin(a),
          q[1] - 0.24,
          q[2] - side * Math.sin(a) - 0.25 * Math.cos(a),
        ],
        { steps: 6, slack: 0.03 },
      );
    },
    async look(p) {
      // Turn the head the way the arrow asks.
      const d = sub(p, this.head);
      const goal = Math.atan2(-d[0], -d[2]) - this.yaw;
      const tilt = Math.max(-0.75, Math.min(0.5, Math.atan2(d[1], Math.hypot(d[0], d[2]))));
      const [sy, cy, sx, cx] = [
        Math.sin(goal / 2),
        Math.cos(goal / 2),
        Math.sin(tilt / 2),
        Math.cos(tilt / 2),
      ];
      headset.quaternion.set(cy * sx, sy * cx, -sy * sx, cy * cx);
      await this.frames(2);
    },
    async grab(h, p) {
      this.close(h, 0);
      await this.move(h, p);
      this.close(h);
      await this.frames(5);
    },
    async press(p) {
      const h = this.m[196] === 1 ? 0 : 1;
      const from = () => this.at(238 + h * 3);
      for (const up of [0.11, 0.05, 0.02, 0, -0.012])
        await this.move(h, add(p, [0, up, 0]), { from, steps: 4, slack: 0.004 });
      await this.frames(4);
      await this.move(h, add(p, [0, 0.12, 0]), { from, steps: 5 });
      await this.rest(h);
    },
    get free() {
      return this.m[212] === 0 && this.m[196] !== 0 ? 0 : 1;
    },
    /** False once the work order has moved past the current fastener. */
    unchanged() {
      const now = () => [app.s.selected, app.s.nextStep, app.s.current.loose].join();
      const was = now();
      return () => now() === was;
    },
    async swing(way) {
      const h = this.m[196];
      const mark = this.target;
      const bolt = app.s.nextBolt;
      await this.move(h, mark, { from: () => this.at(229), slack: 0.004 });
      await this.until(() => this.m[197] !== 255, 'the socket to seat');
      const axis = unit(this.at(232).map((n) => -n));
      const arm = sub(this.palm(h), mark);
      const same = this.unchanged();
      for (let sweep = 0; sweep < 6 && same(); sweep++) {
        for (let i = 1; i <= 16 && same(); i++) {
          const p = add(mark, spin(arm, axis, way * 1.15 * (i / 16)));
          await this.move(h, p, { steps: 2, slack: 0.012 });
        }
        for (let i = 7; i >= 0 && same(); i--)
          await this.move(h, add(mark, spin(arm, axis, way * 1.15 * (i / 8))), { steps: 2, slack: 0.012 });
      }
      if (same()) throw Error('The bolt never moved ' + bolt + JSON.stringify(this.state()));
      await this.move(h, add(this.palm(h), add([0, 0.05, 0], axis, 0.05)), { steps: 4 });
    },
    /** Set the jaws on the clip and hold the trigger. */
    async squeeze() {
      const h = this.m[196];
      const same = this.unchanged();
      await this.move(h, this.target, { from: () => this.at(229), slack: 0.004 });
      this.pull(h);
      await this.until(() => !same(), 'the clip to release', 300);
      this.pull(h, 0);
      await this.frames(4);
      return this.move(h, add(this.palm(h), [0, 0.06, 0]), { steps: 4 });
    },
    /** Turn the wrist around the screw, back off, and turn again. */
    async twist(way) {
      const h = this.m[196];
      const same = this.unchanged();
      const mark = this.target;
      await this.move(h, mark, { from: () => this.at(229), slack: 0.004 });
      await this.until(() => this.m[197] !== 255, 'the driver to seat');
      const axis = unit(this.at(232).map((n) => -n));
      const a = -this.yaw;
      const local = [
        axis[0] * Math.cos(a) + axis[2] * Math.sin(a),
        axis[1],
        axis[2] * Math.cos(a) - axis[0] * Math.sin(a),
      ];
      const hand = this.hands[h];
      const turn = async (angle) => {
        const k = Math.sin((way * angle) / 2);
        hand.quaternion.set(local[0] * k, local[1] * k, local[2] * k, Math.cos(angle / 2));
        await this.frames(2);
        await this.move(h, mark, { from: () => this.at(229), steps: 2, slack: 0.01 });
      };
      for (let sweep = 0; sweep < 6 && same(); sweep++) {
        for (let i = 1; i <= 12 && same(); i++) await turn(i * 0.1);
        for (let i = 5; i >= 0 && same(); i--) await turn(i * 0.2);
      }
      hand.quaternion.set(0, 0, 0, 1);
      if (same()) throw Error('The screw never moved ' + JSON.stringify(this.state()));
      await this.move(h, add(this.palm(h), add([0, 0.05, 0], axis, 0.05)), { steps: 4 });
    },
    /** One action for the situation the instructor is describing. */
    async act() {
      // A ride to the next job ends in a new view and a new instruction.
      await this.until(() => !this.m[218], 'the ride to end');
      // The lift takes a moment. Nobody sets a socket on a moving car.
      for (let before = null; ; before = this.target) {
        await this.frames(3);
        if (before && len(sub(this.target, before)) < 0.001) break;
      }
      await this.frames(3);
      const { id } = coach;
      const { target } = this;
      const goal = coach.now.target;
      await this.look(target);
      if (id === 'welcome') return this.until(() => coach.id !== id, 'the welcome to end', 900);
      if (id === 'fit') {
        await this.move(1, target);
        this.pull(1);
        await this.frames(5);
        this.pull(1, 0);
        return this.rest(1);
      }
      if (goal === 'go' || goal === 'tablet' || goal === 'lift') {
        await this.press(target);
        return this.until(() => !app.stroke, 'the machine to finish', 900);
      }
      if (goal === 'wheel') {
        const h = this.free;
        const from = () => this.at(238 + h * 3);
        const out = unit(sub(this.head, target));
        for (const gap of [0.12, 0.05, 0]) await this.move(h, add(target, out, gap), { from, steps: 6 });
        await this.frames(4);
        return this.move(h, add(target, out, 0.14), { from, steps: 4 });
      }
      if (goal === 'tool') {
        const h = this.free;
        if (this.m[196] < 2 && this.m[196] !== h) await this.open(this.m[196]);
        await this.grab(h, target);
        await this.until(() => this.m[195] > 0, 'the tool to be held', 60);
        // Lift it clear of the tray before anything else.
        return this.move(h, add(this.palm(h), [0, 0.1, 0]), { steps: 5 });
      }
      if (id === 'stow') {
        const h = this.m[196];
        await this.move(h, add(target, [0, 0.08, 0]));
        return this.open(h);
      }
      if (id === 'scan.port' || id === 'meter.touch' || id === 'tool.touch') {
        const h = this.m[196];
        await this.move(h, target, { from: () => this.at(229) });
        return this.until(() => coach.id !== id, 'the reading to finish', 600);
      }
      if (id === 'inspect') {
        await this.move(this.free, target);
        return this.until(() => coach.id !== id, 'the inspection to finish', 600);
      }
      if (goal === 'hood') {
        const up = id === 'hood.open';
        const h = this.free;
        await this.grab(h, target);
        const from = this.palm(h);
        for (let i = 1; i <= 24 && coach.id === id; i++)
          await this.move(h, add(from, [0, (up ? 0.36 : -0.36) * (i / 24), 0]), { steps: 2, slack: 0.02 });
        this.close(h, 0);
        await this.until(() => coach.id !== id, 'the hood to move', 300);
        return this.rest(h);
      }
      if (id === 'pliers.squeeze') return this.squeeze();
      if (id === 'driver.twist') return this.twist(app.s.nextStep === 'REMOVE' ? 1 : -1);
      if (goal === 'bolt') return this.swing(app.s.nextStep === 'REMOVE' ? 1 : -1);
      if (id === 'pull') {
        const h = this.free;
        await this.grab(h, target);
        const out = this.at(232);
        const away = unit(add(sub(this.head, target), [0, 0.3, 0]));
        const from = this.palm(h);
        for (let i = 1; i <= 20 && coach.id === id; i++)
          await this.move(h, add(from, away, 0.3 * (i / 20)), { steps: 2, slack: 0.02 });
        return void out;
      }
      if (goal === 'mat' && id.startsWith('mat')) {
        const h = this.m[212] === 2 ? 0 : 1;
        await this.move(h, add(target, [0, 0.07, 0]));
        await this.open(h);
        return this.frames(10);
      }
      if (id === 'crate' || id === 'seat.take') {
        const h = this.free;
        await this.grab(h, target);
        return this.until(() => this.m[198] > 0, 'the part to be held', 60);
      }
      if (id === 'seat') {
        const h = this.m[212] === 2 ? 0 : 1;
        await this.move(h, target, { from: () => this.at(235), steps: 24 });
        await this.until(() => coach.id !== id, 'the part to seat', 120);
        return this.open(h);
      }
      if (id === 'dyno.lever') {
        const h = 1;
        await this.move(h, add(target, [0, 0.01, 0.02]));
        this.pull(h);
        this.close(h);
        const from = this.palm(h);
        for (let i = 0; i < 400 && coach.id === id; i++) {
          await this.move(h, add(from, [0.526 * Math.min(0.72, i / 60), 0, 0]), { steps: 1, slack: 0.006 });
          await this.frames(2);
        }
        this.pull(h, 0);
        this.close(h, 0);
        return this.rest(h);
      }
      if (id === 'paid') return this.until(() => coach.id !== id, 'the pay card', 900);
      if (id === 'walk') return this.walk(target);
      if (goal === 'clip') {
        const h = this.free;
        await this.grab(h, target);
        const from = this.palm(h);
        const back = unit(sub(this.head, target));
        for (let i = 1; i <= 12 && !app.s.active; i++)
          await this.move(h, add(from, back, 0.02 * i), { steps: 1 });
        return this.open(h);
      }
      throw Error('No idea what to do: ' + JSON.stringify(this.state()));
    },
    stick(x, y, h = 0) {
      this.hands[h].updateAxes('thumbstick', x, y);
    },
    async walk(p, near = 0.35) {
      if (isHand) {
        // Without a stick, take real steps across the room.
        const d = sub(this.room(p), this.room(this.head));
        const { x, y, z } = headset.position;
        for (let i = 1; i <= 60; i++) {
          headset.position.set(x + (d[0] * i) / 60, y, z + (d[2] * i) / 60);
          await this.frames();
        }
        return this.frames(80);
      }
      for (let i = 0; i < 900; i++) {
        const d = sub(p, this.head);
        if (Math.hypot(d[0], d[2]) < near) break;
        const f = Math.atan2(-this.m[117], -this.m[119]);
        const a = Math.atan2(-d[0], -d[2]) - f;
        this.stick(-Math.sin(a), -Math.cos(a));
        await this.frames();
      }
      this.stick(0, 0);
      await this.frames(6);
    },
  };
  window.bot = bot;
};

/**
 * A clock that moves one headset frame at a time, however fast the machine
 * draws. Runs are repeatable, and a five-minute repair takes seconds.
 */
export const clock = `{
  let now=performance.now();
  const raf=window.requestAnimationFrame.bind(window);
  performance.now=()=>now;
  let last=-1;
  window.requestAnimationFrame=(fn)=>raf((t)=>{ if(t!==last){last=t;now+=1000/72;} fn(now); });
}`;
export const uncapped = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

/** Expose the running game to the robot. */
export async function board(page) {
  await page.evaluate(async () => {
    const { Coach } = await import('./web/coach.js');
    const { step } = Coach.prototype;
    Coach.prototype.step = function (...args) {
      window.coach = this;
      window.app = this.app;
      window.work = this.work;
      return step.apply(this, args);
    };
  });
  await page.click('#enterVR');
  await page.waitForFunction(() => window.coach && app.sim.meter[161] === 1);
  // Recorded lines play in real time. The robot does not wait for them.
  await page.evaluate(() => {
    window.said = [];
    app.hooks.speak = (id) => said.push(id);
    app.hooks.speaking = () => false;
  });
  await page.evaluate(robot);
}

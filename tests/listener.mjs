// Observe the actual sources started by Web Audio and the samples delivered
// to the speakers. The probes have no output and never drive the game.
export async function listen(page) {
  await page.evaluate(async () => {
    const { GarageAudio } = await import('./web/sound.js');
    const { frame } = GarageAudio.prototype;
    const ears = (window.ears = { starts: [], peaks: {}, active: new Set(), contexts: new Set() });
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const id = Object.keys(ears.mix.buf).find((name) => ears.mix.buf[name] === this.buffer);
      const result = start.apply(this, args);
      if (id) {
        const event = { id, loop: this.loop, offset: args[1] || 0 };
        ears.starts.push(event);
        ears.active.add(event);
        this.addEventListener('ended', () => ears.active.delete(event));
      }
      return result;
    };
    GarageAudio.prototype.frame = function (...args) {
      ears.mix = this;
      if (this.ac && !ears.contexts.has(this.ac)) {
        ears.contexts.add(this.ac);
        for (const [key, node] of Object.entries({ out: this.out, ...this.buses })) {
          const scope = this.ac.createAnalyser();
          scope.fftSize = 4096;
          node.connect(scope);
          const data = new Float32Array(scope.fftSize);
          setInterval(() => {
            scope.getFloatTimeDomainData(data);
            let peak = 0;
            for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
            ears.peaks[key] = Math.max(peak, ears.peaks[key] || 0);
            if (key === 'out') ears.level = peak;
          }, 27);
        }
      }
      return frame.apply(this, args);
    };
  });
  await page.waitForFunction(() => !!window.ears?.mix);
}
export const played = (p, name) => p.waitForFunction((name) => ears.starts.some((s) => s.id === name), name);
export const mixReport = (p) =>
  p.evaluate(() => ({
    contexts: ears.contexts.size,
    starts: ears.starts.map((s) => s.id),
    loops: [...ears.active].filter((s) => s.loop).map((s) => s.id),
    peaks: ears.peaks,
    level: ears.level,
  }));

import { T } from './timeline'

/**
 * Procedural sound design for the landing sequence, synthesised with the Web Audio API.
 * No audio files are shipped, so there is no third-party sound licence to track.
 * Layers: diesel engine rumble, reversing beeper, hydraulic pump, pouring sand.
 */
export class TruckSound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private nodes: AudioScheduledSourceNode[] = []

  get enabled() { return this.master !== null }

  /** Must be called from a user gesture (click) so the browser allows audio. */
  async enable(): Promise<void> {
    if (!this.ctx) this.ctx = new AudioContext()
    await this.ctx.resume()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.9
    this.master.connect(this.ctx.destination)
  }

  disable(): void {
    this.stopAll()
    this.master?.disconnect()
    this.master = null
  }

  dispose(): void {
    this.disable()
    void this.ctx?.close()
    this.ctx = null
  }

  /** Schedule every layer from `elapsed` seconds into the sequence. */
  playFrom(elapsed: number): void {
    const ctx = this.ctx, out = this.master
    if (!ctx || !out) return
    this.stopAll()
    const now = ctx.currentTime
    const at = (t: number) => now + Math.max(0, t - elapsed)
    if (elapsed >= T.end) return

    // Diesel engine: two detuned saws through a low-pass, amplitude-modulated at firing rate.
    const engineGain = ctx.createGain()
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260
    engineGain.gain.setValueAtTime(0, now)
    engineGain.gain.linearRampToValueAtTime(0.16, now + 0.3)
    engineGain.gain.setValueAtTime(0.16, at(T.pourEnd))
    engineGain.gain.linearRampToValueAtTime(0.0001, at(T.end))
    const am = ctx.createGain(); am.gain.value = 0.6
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.4
    lfo.connect(lfoDepth).connect(am.gain)
    for (const [f, detune] of [[42, 0], [84, 7]] as const) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = detune
      o.frequency.setValueAtTime(f * 1.15, now)
      o.frequency.linearRampToValueAtTime(f, at(T.reverseEnd))
      o.connect(am); this.track(o, now, at(T.end) + 0.1)
    }
    am.connect(lp).connect(engineGain).connect(out)
    this.track(lfo, now, at(T.end) + 0.1)

    // Reversing beeper: 1 kHz square gated 0.35 s on / 0.35 s off while reversing.
    if (elapsed < T.reverseEnd) {
      const beep = ctx.createOscillator(); beep.type = 'square'; beep.frequency.value = 1040
      const g = ctx.createGain(); g.gain.setValueAtTime(0, now)
      for (let t = Math.ceil(elapsed / 0.7) * 0.7; t < T.reverseEnd; t += 0.7) {
        g.gain.setValueAtTime(0, at(t)); g.gain.linearRampToValueAtTime(0.035, at(t) + 0.01)
        g.gain.setValueAtTime(0.035, at(t + 0.34)); g.gain.linearRampToValueAtTime(0, at(t + 0.35))
      }
      beep.connect(g).connect(out); this.track(beep, now, at(T.reverseEnd))
    }

    // Air brake release when the truck stops.
    if (elapsed < T.reverseEnd + 0.2) this.noiseBurst(at(T.reverseEnd), 0.45, 3200, 0.05)

    // Hydraulic pump: rising whine through a band-pass during the lift.
    if (elapsed < T.liftEnd) {
      const pump = ctx.createOscillator(); pump.type = 'sawtooth'
      pump.frequency.setValueAtTime(95, at(T.liftStart)); pump.frequency.linearRampToValueAtTime(150, at(T.liftEnd))
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 2
      const g = ctx.createGain(); g.gain.setValueAtTime(0, now)
      g.gain.setValueAtTime(0, at(T.liftStart)); g.gain.linearRampToValueAtTime(0.06, at(T.liftStart) + 0.25)
      g.gain.setValueAtTime(0.06, at(T.liftEnd) - 0.2); g.gain.linearRampToValueAtTime(0, at(T.liftEnd))
      pump.connect(bp).connect(g).connect(out); this.track(pump, now, at(T.liftEnd) + 0.05)
    }

    // Sand: filtered noise swelling then trailing off.
    if (elapsed < T.pourEnd) this.noiseBurst(at(T.pourStart), T.pourEnd - T.pourStart + 0.6, 1400, 0.22, true)
  }

  private noiseBurst(start: number, duration: number, freq: number, peak: number, swell = false) {
    const ctx = this.ctx!, out = this.master!
    const len = Math.ceil(ctx.sampleRate * duration)
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let brown = 0
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1
      brown = (brown + 0.08 * white) / 1.02
      data[i] = swell ? white * 0.5 + brown * 2.5 : white
    }
    const src = ctx.createBufferSource(); src.buffer = buffer
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.7
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(peak, start + (swell ? duration * 0.3 : 0.03))
    g.gain.setValueAtTime(peak, start + duration * (swell ? 0.6 : 0.3))
    g.gain.linearRampToValueAtTime(0.0001, start + duration)
    src.connect(bp).connect(g).connect(out)
    this.track(src, start, start + duration)
  }

  private track(node: AudioScheduledSourceNode, start: number, stop: number) {
    node.start(start); node.stop(stop)
    this.nodes.push(node)
    node.onended = () => { this.nodes = this.nodes.filter((n) => n !== node) }
  }

  private stopAll() {
    for (const n of this.nodes) { try { n.stop() } catch { /* already stopped */ } }
    this.nodes = []
  }
}

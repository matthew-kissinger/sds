// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import type { AudioAssetId, AudioLoopId } from './types';
import { AUDIO_LOOP_IDS } from './types';

interface LoopVoice {
  readonly element: HTMLAudioElement;
  readonly source: MediaElementAudioSourceNode;
  readonly gain: GainNode;
  readonly panner: PannerNode | null;
  level: number;
  x: number;
  z: number;
}

const SPATIAL_LOOPS = new Set<AudioLoopId>([
  'pant-loop',
]);

/**
 * Pant reference distance, m, for each rig the listener can be sitting on.
 *
 * The pant is the only spatial loop and it is bolted to the dog, so unlike the
 * one-shots in `graph.ts` there is exactly one distance to hold and the fit is
 * exact rather than a compromise across a 200 m field. Classic did not move and
 * keeps the 20 m the mix was approved at. The Follow eye went from 21.05 m to
 * 29.10 m from the dog in landscape, which costs the pant 1.96 dB at 20 m;
 * 27.65 m restores it to 0.00 dB, and portrait to -0.13 dB. Blended on the live
 * rig weight for the reason `graph.ts` gives: one constant for both rigs made
 * the pant 2.27 dB louder in Classic, the mode the game loads in.
 *
 * The maxima ride the same pair. The inverse model's gain does not read
 * maxDistance, so they are kept in step rather than being part of the fit.
 */
const CLASSIC_REF_DISTANCE = 20;
const FOLLOW_REF_DISTANCE = 27.65;
const CLASSIC_MAX_DISTANCE = 190;
const FOLLOW_MAX_DISTANCE = 263;

/** Preserve the approved recordings at their natural pitch and tempo. */
export const LOOP_PLAYBACK_RATES: Readonly<Record<AudioLoopId, number>> = {
  'birds-loop': 1,
  'pant-loop': 1,
};

/**
 * Owns the independently mixed continuous layers. Voices are started once at
 * zero gain after unlock, then state changes only touch AudioParams. That keeps
 * pause/resume and restarts free of stacked HTMLMediaElement loops.
 */
export class SoundscapeLoops {
  private readonly voices = new Map<AudioLoopId, LoopVoice>();
  /** Where the camera stands between its two rigs: 0 Classic, 1 Follow. */
  private cameraBlend = 0;

  constructor(
    private readonly context: AudioContext,
    private readonly getUrl: (id: AudioAssetId) => string,
    private readonly getBus: (id: AudioLoopId) => AudioNode,
    private readonly createElement: (url: string) => HTMLAudioElement,
  ) {}

  /** Begin browser-managed streaming/decoding without starting playback. */
  prepare(): void {
    if (this.voices.size > 0) return;
    for (const id of AUDIO_LOOP_IDS) {
      const element = this.createElement(this.getUrl(id));
      element.loop = true;
      element.preload = 'auto';
      // Chromium resets playbackRate to defaultPlaybackRate when load() runs.
      // Set the authored rate as the media default so the loop periods do
      // not silently collapse back to synchronized 1x playback in production.
      element.defaultPlaybackRate = LOOP_PLAYBACK_RATES[id];
      const source = this.context.createMediaElementSource(element);
      const gain = this.context.createGain();
      const panner = SPATIAL_LOOPS.has(id) ? this.makePanner() : null;
      gain.gain.value = 0;
      source.connect(gain);
      if (panner === null) gain.connect(this.getBus(id));
      else {
        gain.connect(panner);
        panner.connect(this.getBus(id));
      }
      element.load();
      element.playbackRate = LOOP_PLAYBACK_RATES[id];
      this.voices.set(id, { element, source, gain, panner, level: 0, x: 0, z: 0 });
    }
  }

  start(): boolean {
    this.prepare();
    let attempted = false;
    for (const voice of this.voices.values()) {
      if (!voice.element.paused) continue;
      attempted = true;
      void voice.element.play().catch(() => {
        // The next accepted gesture calls start again. Playback policy is not
        // a graph failure and must not take down the field.
      });
    }
    return attempted;
  }

  /** Pause in place so resume reuses the same elements, sources and offsets. */
  pause(): void {
    for (const voice of this.voices.values()) voice.element.pause();
  }

  /**
   * Which rig the listener is on. A loop outlives any number of camera swaps,
   * so its panner is retuned in place rather than only at construction.
   */
  setCameraBlend(weight: number): void {
    this.cameraBlend = Math.max(0, Math.min(1, weight));
    for (const voice of this.voices.values()) {
      if (voice.panner !== null) this.applyRig(voice.panner);
    }
  }

  set(id: AudioLoopId, level: number, x?: number, z?: number): void {
    const voice = this.voices.get(id);
    if (voice === undefined) return;
    const now = this.context.currentTime;
    const target = Math.max(0, Math.min(1, level));
    if (Math.abs(target - voice.level) > 0.002) {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(target, now, 0.8);
      voice.level = target;
    }
    if (x !== undefined && z !== undefined && voice.panner !== null) {
      if (!voice.panner.positionX) {
        if (Math.abs(x - voice.x) > 0.01 || Math.abs(z - voice.z) > 0.01) {
          voice.panner.setPosition(x, 1, z);
          voice.x = x;
          voice.z = z;
        }
        return;
      }
      if (Math.abs(x - voice.x) > 0.01) {
        voice.panner.positionX.setValueAtTime(x, now);
        voice.x = x;
      }
      if (Math.abs(z - voice.z) > 0.01) {
        voice.panner.positionZ.setValueAtTime(z, now);
        voice.z = z;
      }
    }
  }

  stop(): void {
    for (const voice of this.voices.values()) {
      voice.element.pause();
      voice.element.removeAttribute('src');
      voice.element.load();
      voice.source.disconnect();
      voice.gain.disconnect();
      voice.panner?.disconnect();
    }
    this.voices.clear();
  }

  private makePanner(): PannerNode {
    const panner = this.context.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.rolloffFactor = 0.65;
    if (panner.positionY) panner.positionY.value = 1;
    else panner.setPosition(0, 1, 0);
    this.applyRig(panner);
    return panner;
  }

  private applyRig(panner: PannerNode): void {
    panner.refDistance = CLASSIC_REF_DISTANCE
      + (FOLLOW_REF_DISTANCE - CLASSIC_REF_DISTANCE) * this.cameraBlend;
    panner.maxDistance = CLASSIC_MAX_DISTANCE
      + (FOLLOW_MAX_DISTANCE - CLASSIC_MAX_DISTANCE) * this.cameraBlend;
  }
}

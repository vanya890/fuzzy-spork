import assert from "node:assert/strict";
import test from "node:test";

import { createAudioBus } from "../src/game/audio.mjs";

class FakeAudioParam {
  constructor(value = 0) {
    this.value = value;
    this.events = [];
  }

  setValueAtTime(value, time) {
    this.events.push({ type: "set", value, time });
    this.value = value;
  }

  linearRampToValueAtTime(value, time) {
    this.events.push({ type: "linear", value, time });
    this.value = value;
  }

  exponentialRampToValueAtTime(value, time) {
    this.events.push({ type: "exponential", value, time });
    this.value = value;
  }

  setTargetAtTime(value, time, constant) {
    this.events.push({ type: "target", value, time, constant });
    this.value = value;
  }
}

class FakeNode {
  constructor() {
    this.connections = [];
    this.disconnected = false;
  }

  connect(target) {
    this.connections.push(target);
    return target;
  }

  disconnect() {
    this.disconnected = true;
  }
}

class FakeOscillator extends FakeNode {
  constructor() {
    super();
    this.frequency = new FakeAudioParam();
    this.type = "sine";
    this.startedAt = null;
    this.stoppedAt = null;
    this.onended = null;
  }

  start(time) {
    this.startedAt = time;
  }

  stop(time) {
    this.stoppedAt = time;
  }
}

class FakeGain extends FakeNode {
  constructor() {
    super();
    this.gain = new FakeAudioParam();
  }
}

class FakeAudioContext {
  static instances = [];

  constructor() {
    this.state = "suspended";
    this.currentTime = 12;
    this.destination = new FakeNode();
    this.gains = [];
    this.oscillators = [];
    this.closed = false;
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }

  async resume() {
    this.state = "running";
  }

  async close() {
    this.closed = true;
    this.state = "closed";
  }
}

function resetFakeContexts() {
  FakeAudioContext.instances = [];
}

test("does not create AudioContext until a user gesture unlocks audio", async () => {
  resetFakeContexts();
  const bus = createAudioBus({ AudioContextCtor: FakeAudioContext });

  assert.equal(FakeAudioContext.instances.length, 0);
  assert.equal(bus.laser(), false);
  assert.equal(await bus.unlock(), true);
  assert.equal(FakeAudioContext.instances.length, 1);
  assert.equal(bus.laser(), true);
  assert.equal(FakeAudioContext.instances[0].oscillators.length, 1);
});

test("schedules short, bounded oscillator envelopes for each arcade effect", async () => {
  resetFakeContexts();
  const bus = createAudioBus({ AudioContextCtor: FakeAudioContext });
  await bus.unlock();

  assert.equal(bus.laser(), true);
  assert.equal(bus.explosion(), true);
  assert.equal(bus.damage(), true);
  assert.equal(bus.gameOver(), true);

  const context = FakeAudioContext.instances[0];
  assert.equal(context.oscillators.length, 7);
  for (const oscillator of context.oscillators) {
    assert.ok(oscillator.startedAt >= context.currentTime);
    assert.ok(oscillator.stoppedAt > oscillator.startedAt);
    assert.equal(oscillator.connections.length, 1);
  }

  assert.equal(context.gains.length, 8);
  assert.equal(context.gains[0].connections[0], context.destination);
});

test("mute suppresses effects and restores the configured master volume", async () => {
  resetFakeContexts();
  const bus = createAudioBus({
    AudioContextCtor: FakeAudioContext,
    masterVolume: 0.4,
  });
  await bus.unlock();

  const context = FakeAudioContext.instances[0];
  const masterGain = context.gains[0];

  assert.equal(bus.setMuted(true), true);
  assert.equal(bus.isMuted(), true);
  assert.equal(masterGain.gain.value, 0);
  assert.equal(bus.laser(), false);

  assert.equal(bus.setMuted(false), false);
  assert.equal(bus.isMuted(), false);
  assert.equal(masterGain.gain.value, 0.4);
  assert.equal(bus.laser(), true);
});

test("supports a muted initial state before AudioContext is created", async () => {
  resetFakeContexts();
  const bus = createAudioBus({
    AudioContextCtor: FakeAudioContext,
    muted: true,
  });

  assert.equal(bus.isMuted(), true);
  assert.equal(await bus.unlock(), true);
  assert.equal(FakeAudioContext.instances[0].gains[0].gain.value, 0);
  assert.equal(bus.explosion(), false);
});

test("degrades to no-op when Web Audio is unavailable or resume fails", async () => {
  const unsupported = createAudioBus({ AudioContextCtor: null });
  assert.equal(await unsupported.unlock(), false);
  assert.equal(unsupported.laser(), false);

  class BlockedAudioContext extends FakeAudioContext {
    async resume() {
      throw new Error("gesture required");
    }
  }

  resetFakeContexts();
  const blocked = createAudioBus({ AudioContextCtor: BlockedAudioContext });
  assert.equal(await blocked.unlock(), false);
  assert.equal(blocked.damage(), false);
});

test("dispose closes the context and makes future operations no-op", async () => {
  resetFakeContexts();
  const bus = createAudioBus({ AudioContextCtor: FakeAudioContext });
  await bus.unlock();

  const context = FakeAudioContext.instances[0];
  await bus.dispose();

  assert.equal(context.closed, true);
  assert.equal(bus.laser(), false);
  assert.equal(await bus.unlock(), false);
  assert.equal(await bus.dispose(), undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createTouchControls } from "../src/game/touch-controls.js";

class FakeCircle {
  constructor(x, y, radius) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.destroyed = false;
  }

  setScrollFactor() { return this; }
  setDepth() { return this; }
  setStrokeStyle() { return this; }
  setFillStyle() { return this; }
  setPosition(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }
  destroy() { this.destroyed = true; }
}

class FakeText extends FakeCircle {
  setOrigin() { return this; }
}

function createScene({ touch = true } = {}) {
  const circles = [];
  const labels = [];
  return {
    circles,
    labels,
    input: new EventEmitter(),
    events: new EventEmitter(),
    sys: { game: { device: { input: { touch } } } },
    add: {
      circle(x, y, radius) {
        const circle = new FakeCircle(x, y, radius);
        circles.push(circle);
        return circle;
      },
      text(x, y) {
        const label = new FakeText(x, y, 0);
        labels.push(label);
        return label;
      }
    }
  };
}

function pointer(id, x, y) {
  return { id, x, y };
}

test("desktop devices do not create or register touch controls by default", () => {
  const scene = createScene({ touch: false });
  const controls = createTouchControls(scene);

  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
  assert.equal(controls.isFiring(), false);
  assert.equal(scene.circles.length, 0);
  assert.equal(scene.input.listenerCount("pointerdown"), 0);
});

test("joystick returns a normalized displacement and clamps its magnitude", () => {
  const scene = createScene();
  const controls = createTouchControls(scene, { width: 960, height: 640 });
  const centerX = 126;
  const centerY = 518;
  const radius = 58;

  scene.input.emit("pointerdown", pointer(1, centerX + radius / 2, centerY));
  assert.deepEqual(controls.getMovementVector(), { x: 0.5, y: 0 });

  scene.input.emit("pointermove", pointer(1, centerX + radius * 3, centerY + radius * 4));
  const vector = controls.getMovementVector();
  assert.ok(Math.abs(Math.hypot(vector.x, vector.y) - 1) < 1e-12);
  assert.ok(Math.abs(vector.x - 0.6) < 1e-12);
  assert.ok(Math.abs(vector.y - 0.8) < 1e-12);
});

test("joystick applies a dead zone and resets when its pointer is released", () => {
  const scene = createScene();
  const controls = createTouchControls(scene);
  const centerX = 126;
  const centerY = 518;

  scene.input.emit("pointerdown", pointer(3, centerX + 2, centerY + 2));
  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });

  scene.input.emit("pointermove", pointer(3, centerX + 40, centerY));
  assert.ok(controls.getMovementVector().x > 0);

  scene.input.emit("pointerup", pointer(3, centerX + 40, centerY));
  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
});

test("movement and held fire work concurrently with independent pointer IDs", () => {
  const scene = createScene();
  const controls = createTouchControls(scene);
  const moveCenter = { x: 126, y: 518 };
  const fireCenter = { x: 842, y: 518 };

  scene.input.emit("pointerdown", pointer(1, moveCenter.x + 30, moveCenter.y));
  scene.input.emit("pointerdown", pointer(2, fireCenter.x, fireCenter.y));

  assert.equal(controls.isFiring(), true);
  assert.ok(controls.getMovementVector().x > 0);

  scene.input.emit("pointerup", pointer(2, fireCenter.x, fireCenter.y));
  assert.equal(controls.isFiring(), false);
  assert.ok(controls.getMovementVector().x > 0);

  scene.input.emit("pointerup", pointer(1, moveCenter.x + 30, moveCenter.y));
  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
});

test("a second pointer cannot steal an occupied control or reuse the same pointer", () => {
  const scene = createScene();
  const controls = createTouchControls(scene);
  const moveCenter = { x: 126, y: 518 };
  const fireCenter = { x: 842, y: 518 };

  scene.input.emit("pointerdown", pointer(1, moveCenter.x + 20, moveCenter.y));
  scene.input.emit("pointerdown", pointer(2, moveCenter.x + 55, moveCenter.y));
  scene.input.emit("pointermove", pointer(2, moveCenter.x + 58, moveCenter.y));
  assert.ok(Math.abs(controls.getMovementVector().x - 20 / 58) < 1e-12);

  scene.input.emit("pointerdown", pointer(1, fireCenter.x, fireCenter.y));
  assert.equal(controls.isFiring(), false);
});

test("pointerupoutside releases both controls safely", () => {
  const scene = createScene();
  const controls = createTouchControls(scene);

  scene.input.emit("pointerdown", pointer(1, 150, 518));
  scene.input.emit("pointerdown", pointer(2, 842, 518));
  scene.input.emit("pointerupoutside", pointer(1, 150, 518));
  scene.input.emit("pointerupoutside", pointer(2, 842, 518));

  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
  assert.equal(controls.isFiring(), false);
});

test("destroy removes listeners and visual objects and is idempotent", () => {
  const scene = createScene();
  const controls = createTouchControls(scene);

  assert.equal(scene.circles.length, 3);
  assert.equal(scene.input.listenerCount("pointerdown"), 1);
  assert.equal(scene.input.listenerCount("pointermove"), 1);
  assert.equal(scene.input.listenerCount("pointerup"), 1);
  assert.equal(scene.input.listenerCount("pointerupoutside"), 1);

  controls.destroy();
  controls.destroy();

  assert.ok(scene.circles.every((circle) => circle.destroyed));
  assert.ok(scene.labels.every((label) => label.destroyed));
  assert.equal(scene.input.listenerCount("pointerdown"), 0);
  assert.equal(scene.input.listenerCount("pointermove"), 0);
  assert.equal(scene.input.listenerCount("pointerup"), 0);
  assert.equal(scene.input.listenerCount("pointerupoutside"), 0);
  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
  assert.equal(controls.isFiring(), false);
});

test("scene shutdown destroys controls automatically", () => {
  const scene = createScene();
  createTouchControls(scene);

  scene.events.emit("shutdown");

  assert.ok(scene.circles.every((circle) => circle.destroyed));
  assert.ok(scene.labels.every((label) => label.destroyed));
  assert.equal(scene.input.listenerCount("pointerdown"), 0);
});


test("invalid geometry and dead-zone settings fail before creating controls", () => {
  const scene = createScene();

  assert.throws(
    () => createTouchControls(scene, { width: 0 }),
    { name: "RangeError" },
  );
  assert.throws(
    () => createTouchControls(scene, { deadZone: 1 }),
    { name: "RangeError" },
  );
  assert.equal(scene.circles.length, 0);
  assert.equal(scene.input.listenerCount("pointerdown"), 0);
});

test("explicitly disabled controls stay inert on touch-capable devices", () => {
  const scene = createScene();
  const controls = createTouchControls(scene, { enabled: false });

  scene.input.emit("pointerdown", pointer(1, 126, 518));
  scene.input.emit("pointerdown", pointer(2, 842, 518));

  assert.deepEqual(controls.getMovementVector(), { x: 0, y: 0 });
  assert.equal(controls.isFiring(), false);
  assert.equal(scene.circles.length, 0);
});

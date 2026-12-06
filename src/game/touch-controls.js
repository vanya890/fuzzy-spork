const DEFAULT_WIDTH = 960;
const DEFAULT_HEIGHT = 640;
const JOYSTICK_RADIUS = 58;
const FIRE_RADIUS = 58;
const DEAD_ZONE = 0.12;
const JOYSTICK_COLOR = 0x4abed8;
const JOYSTICK_ACTIVE_COLOR = 0x79efff;
const FIRE_COLOR = 0xff6384;
const FIRE_ACTIVE_COLOR = 0xffa6bd;
const CONTROL_ALPHA = 0.28;
const ACTIVE_ALPHA = 0.72;

function noopControls() {
  return Object.freeze({
    getMovementVector: () => ({ x: 0, y: 0 }),
    isFiring: () => false,
    destroy: () => {},
  });
}

function isFinitePoint(pointer) {
  return pointer
    && Number.isFinite(pointer.id)
    && Number.isFinite(pointer.x)
    && Number.isFinite(pointer.y);
}

function distanceSquared(x1, y1, x2, y2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}

/**
 * Adds independent, pointer-ID-aware virtual joystick and held-fire controls.
 *
 * The scene keeps ownership of gameplay. This module only reports a normalized
 * movement vector and whether the fire button is currently held.
 */
export function createTouchControls(scene, {
  enabled = scene?.sys?.game?.device?.input?.touch === true,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  joystickRadius = JOYSTICK_RADIUS,
  fireRadius = FIRE_RADIUS,
  deadZone = DEAD_ZONE,
} = {}) {
  if (!enabled) return noopControls();

  if (!scene?.input || typeof scene.input.on !== "function" || typeof scene.input.off !== "function") {
    throw new TypeError("Touch controls require a Phaser scene input event emitter.");
  }
  if (!scene?.events || typeof scene.events.once !== "function" || typeof scene.events.off !== "function") {
    throw new TypeError("Touch controls require a Phaser scene lifecycle event emitter.");
  }
  if (![width, height, joystickRadius, fireRadius].every(Number.isFinite)
    || width <= 0 || height <= 0 || joystickRadius <= 0 || fireRadius <= 0) {
    throw new RangeError("Touch control dimensions and radii must be finite positive numbers.");
  }
  if (!Number.isFinite(deadZone) || deadZone < 0 || deadZone >= 1) {
    throw new RangeError("Touch control deadZone must be between 0 and 1.");
  }

  const horizontalInset = width * 0.123;
  const joystickX = Math.round(horizontalInset + 8);
  const fireX = Math.round(width - horizontalInset);
  const controlY = Math.round(height - height * 0.19);
  const joystickHitRadius = joystickRadius * 1.7;
  const fireHitRadius = fireRadius * 1.7;

  const joystickBase = scene.add.circle(
    joystickX,
    controlY,
    joystickRadius,
    JOYSTICK_COLOR,
    CONTROL_ALPHA,
  ).setScrollFactor(0).setDepth(30).setStrokeStyle(2, 0x9beeff, 0.55);
  const joystickKnob = scene.add.circle(
    joystickX,
    controlY,
    joystickRadius * 0.42,
    JOYSTICK_ACTIVE_COLOR,
    0.58,
  ).setScrollFactor(0).setDepth(31);
  const fireButton = scene.add.circle(
    fireX,
    controlY,
    fireRadius,
    FIRE_COLOR,
    CONTROL_ALPHA,
  ).setScrollFactor(0).setDepth(30).setStrokeStyle(2, 0xffc1d0, 0.65);

  const moveLabel = scene.add.text(joystickX, controlY + joystickRadius + 14, "MOVE", {
    fontFamily: "Arial, sans-serif",
    fontSize: "11px",
    fontStyle: "bold",
    color: "#b9eefa",
  }).setOrigin(0.5).setScrollFactor(0).setDepth(32);
  const fireLabel = scene.add.text(fireX, controlY + fireRadius + 14, "FIRE", {
    fontFamily: "Arial, sans-serif",
    fontSize: "11px",
    fontStyle: "bold",
    color: "#ffd1dc",
  }).setOrigin(0.5).setScrollFactor(0).setDepth(32);

  let movementPointerId = null;
  let firePointerId = null;
  let movementX = 0;
  let movementY = 0;
  let destroyed = false;

  function updateJoystick(pointer) {
    const dx = pointer.x - joystickX;
    const dy = pointer.y - controlY;
    const distance = Math.hypot(dx, dy);

    if (distance <= joystickRadius * deadZone || distance === 0) {
      movementX = 0;
      movementY = 0;
      joystickKnob.setPosition(joystickX, controlY);
      return;
    }

    const magnitude = Math.min(1, distance / joystickRadius);
    const directionX = dx / distance;
    const directionY = dy / distance;
    movementX = directionX * magnitude;
    movementY = directionY * magnitude;

    const knobDistance = Math.min(distance, joystickRadius);
    joystickKnob.setPosition(
      joystickX + directionX * knobDistance,
      controlY + directionY * knobDistance,
    );
  }

  function pointerDown(pointer) {
    if (destroyed || !isFinitePoint(pointer)) return;
    if (pointer.id === movementPointerId || pointer.id === firePointerId) return;

    if (
      movementPointerId === null
      && distanceSquared(pointer.x, pointer.y, joystickX, controlY) <= joystickHitRadius ** 2
    ) {
      movementPointerId = pointer.id;
      updateJoystick(pointer);
      return;
    }

    if (
      firePointerId === null
      && distanceSquared(pointer.x, pointer.y, fireX, controlY) <= fireHitRadius ** 2
    ) {
      firePointerId = pointer.id;
      fireButton.setFillStyle(FIRE_ACTIVE_COLOR, ACTIVE_ALPHA);
    }
  }

  function pointerMove(pointer) {
    if (destroyed || !isFinitePoint(pointer)) return;
    if (pointer.id === movementPointerId) updateJoystick(pointer);
  }

  function releasePointer(pointer) {
    if (destroyed || !pointer || !Number.isFinite(pointer.id)) return;

    if (pointer.id === movementPointerId) {
      movementPointerId = null;
      movementX = 0;
      movementY = 0;
      joystickKnob.setPosition(joystickX, controlY);
    }

    if (pointer.id === firePointerId) {
      firePointerId = null;
      fireButton.setFillStyle(FIRE_COLOR, CONTROL_ALPHA);
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;

    scene.input.off("pointerdown", pointerDown);
    scene.input.off("pointermove", pointerMove);
    scene.input.off("pointerup", releasePointer);
    scene.input.off("pointerupoutside", releasePointer);
    scene.events.off("shutdown", destroy);

    movementPointerId = null;
    firePointerId = null;
    movementX = 0;
    movementY = 0;

    joystickBase.destroy();
    joystickKnob.destroy();
    fireButton.destroy();
    moveLabel.destroy();
    fireLabel.destroy();
  }

  scene.input.on("pointerdown", pointerDown);
  scene.input.on("pointermove", pointerMove);
  scene.input.on("pointerup", releasePointer);
  scene.input.on("pointerupoutside", releasePointer);
  scene.events.once("shutdown", destroy);

  return Object.freeze({
    getMovementVector: () => ({ x: movementX, y: movementY }),
    isFiring: () => firePointerId !== null,
    destroy,
  });
}

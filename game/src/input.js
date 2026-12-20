// Input: keyboard, mouse-drag steering and touch controls all feed one
// plain controls object, so the flight model never cares which device
// the pilot is holding.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    throttleDelta: 0, throttleSet: null,
    pitch: 0, roll: 0, boost: false, brake: false,
    pressed: new Set(),
  };
  let drag = null;
  let stick = { x: 0, y: 0, active: false };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (!event.repeat) state.pressed.add(key);
    keys.add(key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    stick = {
      x: clampUnit((event.clientX - drag.x) / 130),
      y: clampUnit((event.clientY - drag.y) / 130),
      active: true,
    };
  });
  const endDrag = () => { drag = null; stick = { x: 0, y: 0, active: false }; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  const stickEl = document.getElementById("stick");
  const knob = document.getElementById("stickKnob");
  if (stickEl) {
    const moveStick = (event) => {
      const box = stickEl.getBoundingClientRect();
      const dx = (event.clientX - (box.left + box.width / 2)) / (box.width / 2);
      const dy = (event.clientY - (box.top + box.height / 2)) / (box.height / 2);
      stick = { x: clampUnit(dx), y: clampUnit(dy), active: true };
      knob.style.transform = `translate(calc(-50% + ${stick.x * 38}px), calc(-50% + ${stick.y * 38}px))`;
    };
    stickEl.addEventListener("pointerdown", (event) => { stickEl.setPointerCapture(event.pointerId); moveStick(event); });
    stickEl.addEventListener("pointermove", (event) => { if (stick.active) moveStick(event); });
    const release = () => {
      stick = { x: 0, y: 0, active: false };
      knob.style.transform = "translate(-50%, -50%)";
    };
    stickEl.addEventListener("pointerup", release);
    stickEl.addEventListener("pointercancel", release);
  }

  const slider = document.getElementById("throttleSlider");
  const touchHeld = new Set();
  document.querySelectorAll("#touchButtons button").forEach((button) => {
    const action = button.dataset.act;
    button.addEventListener("pointerdown", () => {
      touchHeld.add(action);
      if (action === "gear" || action === "pause") state.pressed.add(action);
    });
    button.addEventListener("pointerup", () => touchHeld.delete(action));
    button.addEventListener("pointerleave", () => touchHeld.delete(action));
  });

  function poll() {
    const up = keys.has("arrowup");
    const down = keys.has("arrowdown");
    const left = keys.has("a") || keys.has("arrowleft");
    const right = keys.has("d") || keys.has("arrowright");
    state.pitch = (up ? 1 : 0) + (down ? -1 : 0) + (stick.active ? -stick.y : 0);
    state.roll = (right ? 1 : 0) + (left ? -1 : 0) + (stick.active ? stick.x : 0);
    state.pitch = clampUnit(state.pitch);
    state.roll = clampUnit(state.roll);
    state.throttleDelta = (keys.has("w") || keys.has("shift") ? 1 : 0)
      + (keys.has("s") || keys.has("control") ? -1 : 0);
    state.throttleSet = slider && document.body.classList.contains("touchMode")
      ? Number(slider.value) / 100 : null;
    state.boost = keys.has(" ") || touchHeld.has("boost");
    state.brake = keys.has("b") || touchHeld.has("brake");
    return state;
  }

  function consume(action) {
    if (!state.pressed.has(action)) return false;
    state.pressed.delete(action);
    return true;
  }

  return { poll, consume, state };
}

function clampUnit(value) {
  return Math.max(-1, Math.min(1, value));
}

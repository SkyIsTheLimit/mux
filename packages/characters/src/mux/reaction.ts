import type { CharacterState } from "../interactive-character.tsx";

export type Expression = "asleep" | "peek" | "alert" | "smile";

function ease(start: number, end: number, elapsed: number) {
  const t = Math.max(0, Math.min(1, (elapsed - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export function muxReaction(state: CharacterState, elapsed: number) {
  const resting = {
    expression: "smile" as Expression,
    pitch: 0,
    roll: 0,
    palm: -0.4,
    hologram: 0,
  };
  if (state === "idle") return resting;

  if (state === "awake") {
    const greeting = elapsed / 1.7;
    return {
      ...resting,
      expression:
        greeting < 55
          ? "asleep"
          : greeting < 185
            ? "peek"
            : greeting < 340
              ? "alert"
              : "smile",
      roll: 0.16 * (ease(50, 180, greeting) - ease(225, 465, greeting)),
    } as const;
  }

  return {
    ...resting,
    expression: elapsed < 210 ? "alert" : "smile",
    pitch: 0.16 * (ease(20, 145, elapsed) - ease(145, 265, elapsed)),
    palm: -0.4 + 0.4 * ease(110, 335, elapsed),
    hologram: ease(255, 485, elapsed),
  } as const;
}

export function muxIdle(elapsed: number) {
  const blink = elapsed >= 3300 && (elapsed - 3300) % 4700 < 115;
  return {
    expression: (blink ? "asleep" : "smile") as Expression,
    yaw: 0.36 * Math.sin((elapsed / 7800) * 2 * Math.PI),
  };
}

export function muxPanelMotion(elapsed: number, waveAt: number) {
  const wave = elapsed - waveAt;
  const raised = ease(0, 310, wave) * (1 - ease(900, 1230, wave));
  return {
    yaw:
      0.29 *
      Math.sin(((elapsed - 900) * 2 * Math.PI) / 7600) *
      ease(820, 1560, elapsed),
    arm: 1.82 * raised,
    wrist:
      0.42 *
      Math.sin((wave * 2 * Math.PI) / 330) *
      ease(230, 360, wave) *
      (1 - ease(830, 960, wave)),
  };
}

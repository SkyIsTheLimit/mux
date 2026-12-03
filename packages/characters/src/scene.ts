import type { CharacterState } from "./interactive-character.tsx";

export type CharacterScene = {
  setState: (state: CharacterState) => void;
  dispose: () => void;
};

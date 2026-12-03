import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { CharacterScene } from "./scene.ts";

const characters = {
  mux: () => import("./mux/scene.ts"),
};

export type CharacterName = keyof typeof characters;
export type CharacterState = "idle" | "awake" | "working";

export function InteractiveCharacter({
  name,
  state = "idle",
  scale = 1,
  children,
}: {
  name: CharacterName;
  state?: CharacterState;
  scale?: number;
  children?: ReactNode;
}) {
  const target = useRef<HTMLSpanElement>(null);
  const scene = useRef<CharacterScene>(null);
  const current = useRef(state);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    current.current = state;
    scene.current?.setState(state);
  }, [state]);

  useEffect(() => {
    const host = target.current;
    if (!host || !("WebGL2RenderingContext" in window)) return;
    let mounted = true;
    setReady(false);

    function fallback() {
      if (mounted) setReady(false);
    }

    void characters[name]()
      .then(({ createScene }) => {
        if (!mounted) return;
        scene.current = createScene(host, current.current, fallback, scale);
        setReady(true);
      })
      .catch(fallback);

    return () => {
      mounted = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [name, scale]);

  return (
    <span
      data-character-state={state}
      style={{
        display: "block",
        position: "relative",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
    >
      {!ready && children}
      <span
        ref={target}
        aria-hidden="true"
        data-character={ready ? name : undefined}
        style={{
          position: "absolute",
          inset: 0,
          visibility: ready ? "visible" : "hidden",
        }}
      />
    </span>
  );
}

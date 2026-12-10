"use client";

import { useEffect, useRef } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { TestScene } from "@/game/engine/scene/TestScene";

export default function TestPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // O Engine obtém o contexto 2D do canvas para desenhar.
    const engine = new Engine(canvas);
    let mounted = true;

    // A cena inicializa antes de o Engine começar a atualizar e desenhar.
    void engine.setScene(new TestScene(engine)).then(() => {
      if (mounted) engine.start();
    });

    return () => {
      mounted = false;
      engine.stop();
    };
  }, []);

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">Exemplo de Canvas 2D</h1>
      <p>Use WASD ou as setas para mover o quadrado. Pressione Enter ou Espaço para mudar a cor por um instante.</p>
      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        className="block h-auto max-w-full rounded-lg bg-slate-900"
        aria-label="Demonstração de um quadrado controlado pelo teclado"
      />
      <p><code>update(dt)</code> atualiza a posição do quadrado. <code>render(ctx)</code> redesenha o fundo e o quadrado em cada quadro.</p>
    </main>
  );
}

import { useEffect, useRef } from "react";
import { Renderer } from "@/game/engine/graphics/Renderer";

const background = "fundo";
const square = "quadrado";
const label = "texto";

const examples = [
  { title: "1. Fundo", layers: [background], command: "clear()", description: "Cobre toda a área com azul-escuro." },
  { title: "2. Objeto", layers: [square], command: "drawRect()", description: "Pinta só a área do quadrado e do contorno." },
  { title: "3. Interface", layers: [label], command: "drawText()", description: "Pinta as letras. O restante fica transparente." },
  { title: "Quadro composto", layers: [background, square, label], description: "Fundo → quadrado → texto. As letras continuam visíveis sobre o quadrado." },
  { title: "Com a ordem invertida", layers: [background, label, square], description: "Fundo → texto → quadrado. O quadrado cobre as letras na área de interseção." },
] as const;

type Layer = typeof background | typeof square | typeof label;

function LayerExample({ title, layers, command, description }: { title: string; layers: readonly Layer[]; command?: string; description: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    const renderer = new Renderer(ctx);
    const { width, height } = ctx.canvas;
    renderer.clear(width, height);

    const draw: Record<Layer, () => void> = {
      fundo: () => renderer.clear(width, height, "#0f172a"),
      quadrado: () => renderer.drawRect(86, 24, 64, 64, "#38bdf8", "#f8fafc", 2),
      texto: () => renderer.drawText("WASD para mover", 16, 45, {
        color: "#fef08a",
        font: "bold 23px sans-serif",
        align: "left",
        baseline: "top",
      }),
    };

    for (const layer of layers) draw[layer]();
  }, [layers]);

  return (
    <figure className="min-w-0 space-y-2">
      <canvas
        ref={canvasRef}
        width={280}
        height={112}
        role="img"
        aria-label={description}
        className="block h-auto w-full rounded-md border border-slate-400/50"
        style={{
          backgroundColor: "#64748b",
          backgroundImage: "conic-gradient(#475569 25%, #64748b 0 50%, #475569 0 75%, #64748b 0)",
          backgroundSize: "16px 16px",
        }}
      />
      <figcaption className="text-sm">
        <strong className="block">{title}</strong>
        {command && <code className="my-1 inline-block">{command}</code>}
        <span className="block">{description}</span>
      </figcaption>
    </figure>
  );
}

export function CanvasLayers() {
  return (
    <div className="space-y-4 rounded-xl border border-current/20 p-4 sm:p-5">
      <p className="text-sm">O quadriculado indica pixels transparentes. O recorte amplia o quadrado e o texto para destacar a sobreposição.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {examples.slice(0, 3).map((example) => <LayerExample key={example.title} {...example} />)}
      </div>
      <div className="grid gap-4 border-t border-current/20 pt-4 sm:grid-cols-2">
        {examples.slice(3).map((example) => <LayerExample key={example.title} {...example} />)}
      </div>
    </div>
  );
}

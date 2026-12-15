"use client";

import { useEffect, useRef } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { TestScene } from "@/game/engine/scene/TestScene";

import { CanvasLayers } from "./CanvasLayers";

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
    <main className="mx-auto max-w-4xl space-y-10 px-6 py-8 leading-relaxed [&_code]:font-mono [&_code]:font-semibold [&_code]:rounded [&_code]:bg-sky-950 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sky-100 [&_code]:box-decoration-clone [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:font-normal [&_pre_code]:text-inherit [&_h2]:text-xl [&_h2]:font-semibold">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Engine 2D do projeto</h1>
        <p>A cena de teste mostra como a engine transforma entrada do teclado em movimento, eventos e desenhos no Canvas 2D.</p>
      </header>

      <section aria-labelledby="demo" className="space-y-3">
        <h2 id="demo">Demonstração</h2>
        <p>Mova o quadrado com WASD ou as setas. Use Enter, Espaço ou Z para mudar sua cor por um instante e emitir o evento <code>test:confirm</code>. Leve o quadrado até o texto para observar qual elemento fica por cima.</p>
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          className="block h-auto max-w-full rounded-lg bg-slate-900"
          aria-label="Demonstração de um quadrado controlado pelo teclado"
        />
      </section>

      <section aria-labelledby="ciclo" className="space-y-3">
        <h2 id="ciclo">Ciclo de vida e passo fixo</h2>
        <p>A página usa <code>useEffect</code> para criar a <code>Engine</code> no navegador depois que o canvas existe. A engine chama <code>canvas.getContext(&quot;2d&quot;)</code> e compartilha esse contexto com o <code>Renderer</code>. <code>setScene()</code> encerra a cena anterior e aguarda o <code>init()</code> da nova. A página chama <code>start()</code> quando a inicialização termina.</p>
        <p>O navegador chama o loop via <code>requestAnimationFrame</code>. A engine acumula o tempo decorrido, limitado a 100 ms por quadro, e executa <code>update(dt)</code> em passos de 1/60 s. Um quadro pode executar zero, uma ou várias atualizações. Depois, a engine limpa o canvas com <code>clearRect()</code> e chama <code>render(ctx)</code> uma vez para desenhar o estado atual.</p>
        <p>Em <code>TestScene</code>, o deslocamento é <code>direção × 220 × dt</code>, com <code>dt</code> em segundos. Na diagonal, cada componente da direção é multiplicado por <code>Math.SQRT1_2</code> para manter a mesma velocidade total. Ao sair da página, <code>stop()</code> cancela o próximo quadro, desconecta o teclado e chama <code>destroy()</code> da cena ativa.</p>
      </section>

      <section aria-labelledby="camadas" className="space-y-3">
        <h2 id="camadas">Camadas e coordenadas</h2>
        <p>O Canvas 2D trabalha em modo imediato. Cada comando altera os pixels do mesmo canvas na ordem em que é chamado. A próxima pintura pode encobrir os pixels anteriores. Em <code>TestScene.render()</code>, a pilha de camadas é definida por estas três chamadas:</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li><strong>Fundo.</strong> <code>renderer.clear(width, height, &quot;#0f172a&quot;)</code> limpa a área e pinta a cor de fundo.</li>
          <li><strong>Objeto.</strong> <code>renderer.drawRect(...)</code> pinta o quadrado de 36 × 36 pixels com contorno. Sua posição vem de <code>update()</code> e é limitada às bordas em <code>render()</code>.</li>
          <li><strong>Interface no canvas.</strong> <code>renderer.drawText(...)</code> pinta as instruções em <code>(16, 16)</code>. Como o texto é desenhado por último, aparece sobre o quadrado quando os dois se cruzam.</li>
        </ol>
        <CanvasLayers />
        <p>Essa técnica é conhecida como algoritmo do pintor. Pinte do fundo para a frente. Neste exemplo o quadrado é opaco, então ele cobre o que já foi desenhado na sua área. Um sprite com transparência deixa parte das camadas anteriores aparecer.</p>
        <p>As camadas existem como etapas de <code>render()</code>. Ao final, o canvas contém a imagem composta. Para retirar um objeto no quadro seguinte, a engine limpa a área e a cena redesenha as etapas sem o objeto.</p>
        <p>A origem <code>(0, 0)</code> fica no canto superior esquerdo. <code>x</code> cresce para a direita e <code>y</code> para baixo. Os atributos <code>width</code> e <code>height</code> definem a área interna de 640 × 360 pixels. O CSS pode reduzir o tamanho exibido sem alterar as coordenadas usadas pela cena.</p>
      </section>

      <section aria-labelledby="comandos" className="space-y-3">
        <h2 id="comandos">Comandos do Renderer</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:px-3 [&_th]:py-2 [&_tr]:border-b [&_tr]:border-current/20">
            <thead>
              <tr><th scope="col" className="w-2/5">Comando</th><th scope="col">O que faz</th></tr>
            </thead>
            <tbody>
              <tr><td><code>clear(w, h, cor?)</code></td><td>Usa <code>setTransform()</code> para limpar com a transformação identidade, chama <code>clearRect()</code> e, se houver cor, preenche com <code>fillRect()</code>.</td></tr>
              <tr><td><code>drawRect(x, y, w, h, fundo, contorno, espessura)</code></td><td>Usa <code>fillRect()</code> para o preenchimento e <code>strokeRect()</code> para o contorno. Uma string vazia omite a pintura correspondente.</td></tr>
              <tr><td><code>drawText(texto, x, y, opções)</code></td><td>Usa <code>fillText()</code>. As opções <code>color</code>, <code>font</code>, <code>align</code> e <code>baseline</code> controlam o estilo e a ancoragem do texto.</td></tr>
              <tr><td><code>drawImage(imagem, opções)</code></td><td>Desenha um sprite via <code>ctx.drawImage()</code>. As opções definem posição, tamanho, opacidade (<code>alpha</code>), origem no centro (<code>centered</code>) e espelhamento horizontal (<code>flipX</code>).</td></tr>
              <tr><td><code>save()</code>, <code>applyCamera(câmera)</code>, <code>restore()</code></td><td>Guarde o estado, aplique a translação inversa da posição da câmera e do tremor, desenhe o mundo e restaure o estado antes de desenhar a interface fixa.</td></tr>
            </tbody>
          </table>
        </div>
        <p>Os métodos de desenho isolam seu estado com <code>ctx.save()</code> e <code>ctx.restore()</code>. Essas chamadas guardam propriedades como cores, opacidade e transformação. Os pixels já pintados permanecem no canvas.</p>
        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-sm text-slate-100"><code>{`renderer.save()
renderer.applyCamera({ x: 100, y: 0, shakeX: 0, shakeY: 0 })
renderer.drawRect(120, 80, 36, 36, "#38bdf8", "#f8fafc", 2)
renderer.restore()

renderer.drawText("Interface fixa", 16, 16, {
  color: "#cbd5e1",
  font: "14px sans-serif",
  align: "left",
  baseline: "top",
})`}</code></pre>
        <p>Nesse exemplo, o quadrado começa em <code>x = 20</code> na tela por causa da câmera. O texto continua em <code>x = 16</code> porque é desenhado após <code>restore()</code>.</p>
      </section>

      <section aria-labelledby="entrada" className="space-y-3">
        <h2 id="entrada">Teclado, eventos e recursos</h2>
        <p><code>InputManager.isDown()</code> consulta se uma ação está mantida. <code>justPressed()</code> e <code>justReleased()</code> sinalizam as transições, que a engine limpa ao fim de cada passo de atualização. A cena usa <code>isDown()</code> para movimento contínuo e <code>justPressed(&quot;confirm&quot;)</code> para iniciar um pulso de cor de cerca de 250 ms.</p>
        <p>Na mesma atualização, <code>events.emit(&quot;test:confirm&quot;, &#123; x, y &#125;)</code> envia a posição naquele instante. O <code>EventBus</code> permite que outro componente escute com <code>events.on()</code> e use a função retornada para cancelar a assinatura. A cor do quadrado vem do temporizador da própria cena.</p>
        <p>Para cenas com sprites ou áudio, <code>AssetLoader</code> oferece <code>loadImage()</code> e <code>loadSound()</code>, com cache por chave. Uma cena pode aguardar os recursos em <code>init()</code> e recuperar um sprite com <code>getImage()</code> para passá-lo a <code>renderer.drawImage()</code>.</p>
      </section>
    </main>
  );
}

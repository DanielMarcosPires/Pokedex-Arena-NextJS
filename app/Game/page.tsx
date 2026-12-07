import { GameCanvas } from "@/components/game/GameCanvas";

export default function GamePage() {
  return (
    <main className="game-page flex min-h-dvh min-w-0 w-full flex-col items-center bg-slate-950 px-2 py-3 sm:px-6 sm:py-6">
      <GameCanvas />
    </main>
  );
}
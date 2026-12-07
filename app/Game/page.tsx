import { GameCanvas } from "@/components/game/GameCanvas";

export default function GamePage() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-slate-950 px-3 py-6 sm:px-6">
      <GameCanvas />
    </main>
  );
}
import { GameCanvas } from "@/components/game/GameCanvas";

export default function GamePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <GameCanvas />
    </main>
  );
}
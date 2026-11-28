import PokemonMoves from "@/components/pokedex/moves/PokemonMoves";
import { PokemonStats } from "@/components/pokedex/stats/PokemonStats";
import Description from "@/components/layout/Description";
import Hero from "@/components/layout/Hero/Hero";

export default function Home() {
  return (
    <main>
      <Hero />
      <Description>
        <PokemonStats />
        <PokemonMoves />
      </Description>
    </main>
  );
}
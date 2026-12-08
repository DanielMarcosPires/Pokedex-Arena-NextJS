import PokemonMoves from "@/components/pokedex/moves/PokemonMoves";
import { PokemonStats } from "@/components/pokedex/stats/PokemonStats";
import Description from "@/components/layout/Description";
import Hero from "@/components/layout/Hero/Hero";
import Header from "@/components/layout/Header";

export default function Home() {
  return (
    <main>
      <Header/>
      <Hero />
      <Description>
        <PokemonStats />
        <PokemonMoves />
      </Description>
    </main>
  );
}
"use client";

import { useEffect, useState } from "react";
import { BiDownArrow } from "react-icons/bi";
import { usePokemonTheme } from "@/context/pokemonThemeContext";
import { useTypeTheme } from "@/hooks/useTypeTheme";
import { fetchAbilityDescription } from "./abilityDescriptionLoader";

export default function Abilities() {
  const { types, pokemon } = usePokemonTheme();
  const [expandedAbility, setExpandedAbility] = useState<string | null>(null);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [loadingAbility, setLoadingAbility] = useState<string | null>(null);

  const { cardClassName, surfaceStyle } = useTypeTheme({
    primaryType: types[0],
    secondaryType: types[1],
  });

  useEffect(() => {
    setExpandedAbility(null);
  }, [pokemon?.name]);

  if (!pokemon) return null;

  async function handleToggleAbility(abilityName: string) {
    if (expandedAbility === abilityName) {
      setExpandedAbility(null);
      return;
    }

    setExpandedAbility(abilityName);

    if (descriptions[abilityName]) return;

    setLoadingAbility(abilityName);
    const description = await fetchAbilityDescription(abilityName);
    setDescriptions((prev) => ({ ...prev, [abilityName]: description }));
    setLoadingAbility((prev) => (prev === abilityName ? null : prev));
  }

  return (
    <div className="flex-1 space-y-3 px-5">
      <h3 className="text-2xl font-semibold tracking-wide">Habilidades:</h3>

      <ul className="flex flex-col gap-3 md:flex-row">
        {pokemon.abilities.map((ability) => {
          const isOpen = expandedAbility === ability.name;
          const isLoading = loadingAbility === ability.name;
          const borderClass = ability.isHidden
            ? "border-amber-400/40"
            : "border-white/10";

          return (
            <li
              key={ability.name}
              style={surfaceStyle}
              className={`w-full overflow-hidden rounded-xl border transition-colors ${borderClass} ${cardClassName}`}
            >
              <button
                type="button"
                onClick={() => void handleToggleAbility(ability.name)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-lg text-white/90 transition hover:bg-white/10"
              >
                <span className="inline-flex flex-wrap items-center gap-2 text-left">
                  <span className="font-medium capitalize">
                    {ability.name.replaceAll("-", " ")}
                  </span>

                  {ability.isHidden ? (
                    <span className="rounded-md border border-amber-400/30 bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-200">
                      Oculta
                    </span>
                  ) : null}
                </span>

                <span
                  className={`shrink-0 text-xs opacity-75 transition-transform duration-200 ${isOpen ? "rotate-180" : ""
                    }`}
                >
                  <BiDownArrow />
                </span>
              </button>

              {isOpen ? (
                <div className="border-t border-white/10 bg-black/25 px-3.5 py-2.5 text-sm leading-relaxed text-white/80">
                  {isLoading ? (
                    <p className="opacity-70">Carregando descrição...</p>
                  ) : (
                    <p>{descriptions[ability.name]}</p>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
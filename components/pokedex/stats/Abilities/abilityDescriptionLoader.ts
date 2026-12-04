interface AbilityApiResponse {
    effect_entries: Array<{
        short_effect: string;
        language: { name: string };
    }>;
    flavor_text_entries: Array<{
        flavor_text: string;
        language: { name: string };
    }>;
}

export function extractAbilityDescription(data: AbilityApiResponse): string {
    const englishEffect = data.effect_entries?.find(
        (entry) => entry.language.name === "en"
    );
    if (englishEffect?.short_effect) {
        return englishEffect.short_effect.replaceAll("\n", " ").trim();
    }

    const englishFlavor = data.flavor_text_entries?.find(
        (entry) => entry.language.name === "en"
    );
    if (englishFlavor?.flavor_text) {
        return englishFlavor.flavor_text.replace(/[\n\f\r]+/g, " ").trim();
    }

    return "Sem descrição disponível para esta habilidade.";
}

export async function fetchAbilityDescription(abilityName: string): Promise<string> {
    const slug = abilityName.trim().toLowerCase();
    try {
        const res = await fetch(`https://pokeapi.co/api/v2/ability/${slug}`);
        if (!res.ok) {
            return "Não foi possível carregar a descrição.";
        }
        const data = (await res.json()) as AbilityApiResponse;
        return extractAbilityDescription(data);
    } catch {
        return "Não foi possível carregar a descrição.";
    }
}
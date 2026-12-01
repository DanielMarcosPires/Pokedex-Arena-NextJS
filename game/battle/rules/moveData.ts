import type { StatBoostTarget } from "./../effectiveness/getTypeEffectiveness";
import type { StatChangeEntry, StatusMoveEffect } from "./types";

export const MIN_STAT_STAGE = -6;
export const MAX_STAT_STAGE = 6;
export const BASE_CRITICAL_HIT_CHANCE = 1 / 24;
export const HIGH_CRITICAL_HIT_CHANCE = 1 / 8;
export const CRITICAL_HIT_MULTIPLIER = 1.5;

export const STAT_LABELS_PT: Record<StatBoostTarget, string> = {
    attack: "Ataque",
    defense: "Defesa",
    specialAttack: "Ataque Especial",
    specialDefense: "Defesa Especial",
    speed: "Velocidade",
};

export const DRAIN_RATIOS: Record<string, number> = {
    absorb: 0.5,
    "mega-drain": 0.5,
    "giga-drain": 0.5,
    "drain-punch": 0.5,
    "leech-life": 0.5,
    "draining-kiss": 0.75,
};

export const HIGH_CRIT_MOVES = new Set([
    "karate-chop",
    "razor-wind",
    "razor-leaf",
    "crabhammer",
    "slash",
    "aeroblast",
    "cross-chop",
    "air-cutter",
    "blaze-kick",
    "leaf-blade",
    "night-slash",
    "shadow-claw",
    "psycho-cut",
    "stone-edge",
    "spacial-rend",
]);

export const INFERRED_STATUS_MOVES: Record<string, StatusMoveEffect> = {
    "sleep-powder": { status: "sleep", chance: 75, target: "enemy" },
    spore: { status: "sleep", chance: 100, target: "enemy" },
    hypnosis: { status: "sleep", chance: 60, target: "enemy" },
    yawn: { status: "sleep", chance: 100, target: "enemy" },
    "poison-powder": { status: "poison", chance: 75, target: "enemy" },
    "poison-gas": { status: "poison", chance: 90, target: "enemy" },
    toxic: { status: "bad-poison", chance: 90, target: "enemy" },
    "will-o-wisp": { status: "burn", chance: 85, target: "enemy" },
    "thunder-wave": { status: "paralysis", chance: 90, target: "enemy" },
    "stun-spore": { status: "paralysis", chance: 75, target: "enemy" },
    glare: { status: "paralysis", chance: 100, target: "enemy" },
    "sludge-bomb": { status: "poison", chance: 30, target: "enemy" },
    "sludge-wave": { status: "poison", chance: 10, target: "enemy" },
    "poison-jab": { status: "poison", chance: 30, target: "enemy" },
    ember: { status: "burn", chance: 10, target: "enemy" },
    flamethrower: { status: "burn", chance: 10, target: "enemy" },
    "fire-blast": { status: "burn", chance: 10, target: "enemy" },
    "fire-punch": { status: "burn", chance: 10, target: "enemy" },
    thunderbolt: { status: "paralysis", chance: 10, target: "enemy" },
    thunder: { status: "paralysis", chance: 30, target: "enemy" },
    "thunder-punch": { status: "paralysis", chance: 10, target: "enemy" },
    "body-slam": { status: "paralysis", chance: 30, target: "enemy" },
    "ice-beam": { status: "freeze", chance: 10, target: "enemy" },
    "ice-punch": { status: "freeze", chance: 10, target: "enemy" },
    blizzard: { status: "freeze", chance: 10, target: "enemy" },
};

export const INFERRED_SELF_STAT_MOVES: Record<string, StatChangeEntry[]> = {
    // Ataque (+1 / +2)
    "swords-dance": [{ stat: "attack", stages: 2 }],
    howl: [{ stat: "attack", stages: 1 }],
    meditate: [{ stat: "attack", stages: 1 }],
    sharpen: [{ stat: "attack", stages: 1 }],
    "belly-drum": [{ stat: "attack", stages: 6 }],

    // Defesa (+1 / +2)
    "iron-defense": [{ stat: "defense", stages: 2 }],
    "acid-armor": [{ stat: "defense", stages: 2 }],
    barrier: [{ stat: "defense", stages: 2 }],
    harden: [{ stat: "defense", stages: 1 }],
    withdraw: [{ stat: "defense", stages: 1 }],
    "defense-curl": [{ stat: "defense", stages: 1 }],

    // Ataque Especial (+2 / +3)
    "nasty-plot": [{ stat: "specialAttack", stages: 2 }],
    "tail-glow": [{ stat: "specialAttack", stages: 3 }],

    // Defesa Especial (+1 / +2)
    amnesia: [{ stat: "specialDefense", stages: 2 }],
    charge: [{ stat: "specialDefense", stages: 1 }],

    // Velocidade (+2)
    agility: [{ stat: "speed", stages: 2 }],
    "rock-polish": [{ stat: "speed", stages: 2 }],
    autotomize: [{ stat: "speed", stages: 2 }],

    // Múltiplos stats (setup misto)
    "dragon-dance": [
        { stat: "attack", stages: 1 },
        { stat: "speed", stages: 1 },
    ],
    "bulk-up": [
        { stat: "attack", stages: 1 },
        { stat: "defense", stages: 1 },
    ],
    "calm-mind": [
        { stat: "specialAttack", stages: 1 },
        { stat: "specialDefense", stages: 1 },
    ],
    growth: [
        { stat: "attack", stages: 1 },
        { stat: "specialAttack", stages: 1 },
    ],
    "work-up": [
        { stat: "attack", stages: 1 },
        { stat: "specialAttack", stages: 1 },
    ],
    "cosmic-power": [
        { stat: "defense", stages: 1 },
        { stat: "specialDefense", stages: 1 },
    ],
    "defend-order": [
        { stat: "defense", stages: 1 },
        { stat: "specialDefense", stages: 1 },
    ],
    coil: [
        { stat: "attack", stages: 1 },
        { stat: "defense", stages: 1 },
    ],
    "quiver-dance": [
        { stat: "specialAttack", stages: 1 },
        { stat: "specialDefense", stages: 1 },
        { stat: "speed", stages: 1 },
    ],
    "shift-gear": [
        { stat: "attack", stages: 1 },
        { stat: "speed", stages: 2 },
    ],
    "shell-smash": [
        { stat: "attack", stages: 2 },
        { stat: "specialAttack", stages: 2 },
        { stat: "speed", stages: 2 },
        { stat: "defense", stages: -1 },
        { stat: "specialDefense", stages: -1 },
    ],

    // Golpes de dano com boost no próprio usuário
    "power-up-punch": [
        { 
            stat: "attack", 
            stages: 1, 
            chance: 100 
        }],
    "flame-charge": [
        { 
            stat: "speed", 
            stages: 1, 
            chance: 100 
        }],
    "trailblaze": [
        { 
            stat: "speed", 
            stages: 1, 
            chance: 100 
        }],
    "charge-beam": [
        { 
            stat: "specialAttack", 
            stages: 1, 
            chance: 70 
        }],
    "metal-claw": [
        { 
            stat: "attack", 
            stages: 1, 
            chance: 10 
        }],
    "meteor-mash": [
        { 
            stat: "attack", 
            stages: 1, 
            chance: 20 
        }],
    "steel-wing": [
        { 
            stat: "defense", 
            stages: 1, 
            chance: 10 
        }],
    "ancient-power": [
        { stat: "attack", stages: 1, chance: 10 },
        { stat: "defense", stages: 1, chance: 10 },
        { stat: "specialAttack", stages: 1, chance: 10 },
        { stat: "specialDefense", stages: 1, chance: 10 },
        { stat: "speed", stages: 1, chance: 10 },
    ],
    "ominous-wind": [
        { stat: "attack", stages: 1, chance: 10 },
        { stat: "defense", stages: 1, chance: 10 },
        { stat: "specialAttack", stages: 1, chance: 10 },
        { stat: "specialDefense", stages: 1, chance: 10 },
        { stat: "speed", stages: 1, chance: 10 },
    ],
    "silver-wind": [
        { 
            stat: "attack", 
            stages: 1, 
            chance: 10 
        },
        { 
            stat: "defense", 
            stages: 1, 
            chance: 10 
        },
        { 
            stat: "specialAttack", 
            stages: 1, 
            chance: 10 
        },
        { 
            stat: "specialDefense", 
            stages: 1, 
            chance: 10 
        },
        { 
            stat: "speed", 
            stages: 1, 
            chance: 10 
        },
    ],
    "close-combat": [
        { 
            stat: "defense", 
            stages: -1, 
            chance: 100 
        },
        { 
            stat: "specialDefense", 
            stages: -1, 
            chance: 100 
        },
    ],
    superpower: [
        { 
            stat: "attack", 
            stages: -1, 
            chance: 100 
        },
        { 
            stat: "defense", 
            stages: -1, 
            chance: 100 
        },
    ],
    overheat: [{ stat: "specialAttack", stages: -2, chance: 100 }],
    "draco-meteor": [{ stat: "specialAttack", stages: -2, chance: 100 }],
    "leaf-storm": [{ stat: "specialAttack", stages: -2, chance: 100 }],
};

export const INFERRED_ENEMY_STAT_MOVES: Record<string, StatChangeEntry[]> = {
    // Ataque do inimigo (-1 / -2)
    growl: [{ 
        stat: "attack", 
        stages: -1 
    }],
    "play-nice": [{ 
        stat: "attack", 
        stages: -1 
    }],
    "baby-doll-eyes": [{ 
        stat: "attack", 
        stages: -1 
    }],
    charm: [{ 
        stat: "attack", 
        stages: -2 
    }],
    "feather-dance": [{ 
        stat: "attack", 
        stages: -2 
    }],

    // Defesa do inimigo (-1 / -2)
    leer: [{ 
        stat: "defense", 
        stages: -1 
    }],
    "tail-whip": [{ 
        stat: "defense", 
        stages: -1 
    }],
    screech: [{ 
        stat: "defense", 
        stages: -2 
    }],

    // Ataque Especial do inimigo (-1 / -2)
    confide: [{ 
        stat: "specialAttack", 
        stages: -1 
    }],
    "eerie-impulse": [{ 
        stat: "specialAttack", 
        stages: -2 
    }],
    captivate: [{ 
        stat: "specialAttack", 
        stages: -2 
    }],

    // Defesa Especial do inimigo (-2)
    "fake-tears": [{ 
        stat: "specialDefense", 
        stages: -2 
    }],
    "metal-sound": [{ 
        stat: "specialDefense", 
        stages: -2 
    }],

    // Velocidade do inimigo (-1 / -2)
    "string-shot": [{ 
        stat: "speed", 
        stages: -2 
    }],
    "scary-face": [{ 
        stat: "speed", 
        stages: -2 
    }],
    "cotton-spore": [{ 
        stat: "speed", 
        stages: -2 
    }],

    // Múltiplos stats do inimigo
    tickle: [
        { 
            stat: "attack", 
            stages: -1 
        },
        { 
            stat: "defense", 
            stages: -1 
        },
    ],
    "noble-roar": [
        { 
            stat: "attack", 
            stages: -1 
        },
        { 
            stat: "specialAttack", 
            stages: -1 
        },
    ],
    "tearful-look": [
        { 
            stat: "attack", 
            stages: -1 
        },
        { 
            stat: "specialAttack", 
            stages: -1 
        },
    ],
    "venom-drench": [
        { 
            stat: "attack", 
            stages: -1 
        },
        { 
            stat: "specialAttack", 
            stages: -1 
        },
        { 
            stat: "speed", 
            stages: -1 
        },
    ],
    memento: [
        { 
            stat: "attack", 
            stages: -2 
        },
        { 
            stat: "specialAttack", 
            stages: -2 
        },
    ],

    // Golpes de dano com debuff no inimigo
    "icy-wind": [{ stat: "speed", stages: -1, chance: 100 }],
    electroweb: [{ stat: "speed", stages: -1, chance: 100 }],
    bulldoze: [{ stat: "speed", stages: -1, chance: 100 }],
    "rock-tomb": [{ stat: "speed", stages: -1, chance: 100 }],
    "mud-shot": [{ stat: "speed", stages: -1, chance: 100 }],
    "low-sweep": [{ stat: "speed", stages: -1, chance: 100 }],
    "bubble-beam": [{ stat: "speed", stages: -1, chance: 10 }],
    constrict: [{ stat: "speed", stages: -1, chance: 10 }],
    "mystical-fire": [{ stat: "specialAttack", stages: -1, chance: 100 }],
    snarl: [{ stat: "specialAttack", stages: -1, chance: 100 }],
    "struggle-bug": [{ stat: "specialAttack", stages: -1, chance: 100 }],
    "spirit-break": [{ stat: "specialAttack", stages: -1, chance: 100 }],
    "moonblast": [{ stat: "specialAttack", stages: -1, chance: 30 }],
    crunch: [{ stat: "defense", stages: -1, chance: 20 }],
    "iron-tail": [{ stat: "defense", stages: -1, chance: 30 }],
    "rock-smash": [{ stat: "defense", stages: -1, chance: 50 }],
    "razor-shell": [{ stat: "defense", stages: -1, chance: 50 }],
    "crush-claw": [{ stat: "defense", stages: -1, chance: 50 }],
    "shadow-ball": [{ stat: "specialDefense", stages: -1, chance: 20 }],
    psychic: [{ stat: "specialDefense", stages: -1, chance: 10 }],
    "energy-ball": [{ stat: "specialDefense", stages: -1, chance: 10 }],
    "earth-power": [{ stat: "specialDefense", stages: -1, chance: 10 }],
    "flash-cannon": [{ stat: "specialDefense", stages: -1, chance: 10 }],
    "acid-spray": [{ stat: "specialDefense", stages: -2, chance: 100 }],
    acid: [{ stat: "specialDefense", stages: -1, chance: 10 }],
};


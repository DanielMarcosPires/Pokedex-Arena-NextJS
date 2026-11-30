import {
    PokemonType,
    MoveCategory,
    StatBoostTarget,
    StatusMoveEffect,
} from "../BattleRules";

export interface StatChangeConfig {
    stat: StatBoostTarget;
    stages: number;
}

export interface KnownMoveConfig {
    type: PokemonType;
    category: MoveCategory;
    power: number;
    accuracy: number;
    priority?: number;
    protectsSelf?: boolean;
    description: string;
    selfBoost?: StatChangeConfig;
    targetDebuff?: StatChangeConfig;
    statusEffect?: StatusMoveEffect;
    healRatio?: number;
    recoilRatio?: number;
}

export const KNOWN_MOVE_STATS: Record<string, KnownMoveConfig> = {
    tackle: {
        type: "normal",
        category: "physical",
        power: 40,
        accuracy: 100,
        priority: 0,
        description: "Investida física direta e confiável contra o alvo.",
    },
    scratch: {
        type: "normal",
        category: "physical",
        power: 40,
        accuracy: 100,
        priority: 0,
        description: "Arranha o oponente com garras afiadas.",
    },
    "quick-attack": {
        type: "normal",
        category: "physical",
        power: 40,
        accuracy: 100,
        priority: 1,
        description: "Ataque físico veloz com prioridade (+1) para tentar acertar primeiro.",
    },
    cut: {
        type: "normal",
        category: "physical",
        power: 50,
        accuracy: 95,
        priority: 0,
        description: "Corte físico preciso com lâminas ou garras.",
    },
    bind: {
        type: "normal",
        category: "physical",
        power: 35,
        accuracy: 85,
        priority: 0,
        description: "Prende o alvo com o corpo e causa dano físico.",
    },
    headbutt: {
        type: "normal",
        category: "physical",
        power: 70,
        accuracy: 100,
        priority: 0,
        description: "Cabeçada física direta contra o alvo.",
    },
    slam: {
        type: "normal",
        category: "physical",
        power: 65,
        accuracy: 85,
        priority: 0,
        description: "Golpe físico pesado desferido contra o oponente.",
    },
    protect: {
        type: "normal",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 4,
        protectsSelf: true,
        description: "Alta prioridade (+4): cria uma barreira que protege contra ataques no turno.",
    },
    detect: {
        type: "fighting",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 4,
        protectsSelf: true,
        description: "Alta prioridade (+4): antecipa o golpe inimigo e evita o dano no turno.",
    },
    "swords-dance": {
        type: "normal",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 0,
        description: "Dança frenética que aumenta muito o Attack do usuário (+2).",
        selfBoost: {
            stat: "attack",
            stages: 2,
        },
    },
    agility: {
        type: "psychic",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 0,
        description: "Relaxa o corpo e aumenta muito a Speed do usuário (+2).",
        selfBoost: {
            stat: "speed",
            stages: 2,
        },
    },
    recover: {
        type: "normal",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 0,
        healRatio: 0.5,
        description: "Restaura até 50% do HP máximo do usuário.",
    },
    "sleep-powder": {
        type: "grass",
        category: "status",
        power: 0,
        accuracy: 75,
        priority: 0,
        description: "Espalha um pó sonífero que pode colocar o alvo para dormir.",
        statusEffect: {
            status: "sleep",
            chance: 75,
            target: "enemy",
        },
    },
    "poison-powder": {
        type: "poison",
        category: "status",
        power: 0,
        accuracy: 75,
        priority: 0,
        description: "Espalha uma nuvem tóxica que pode envenenar o alvo.",
        statusEffect: {
            status: "poison",
            chance: 75,
            target: "enemy",
        },
    },
    toxic: {
        type: "poison",
        category: "status",
        power: 0,
        accuracy: 90,
        priority: 0,
        description: "Envenena o alvo gravemente; o dano aumenta a cada turno.",
        statusEffect: {
            status: "bad-poison",
            chance: 90,
            target: "enemy",
        },
    },
    growl: {
        type: "normal",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 0,
        description: "Rosna de forma intimidadora e reduz o Attack do alvo (-1).",
        targetDebuff: {
            stat: "attack",
            stages: 1,
        },
    },
    "razor-wind": {
        type: "flying",
        category: "physical",
        power: 80,
        accuracy: 100,
        priority: 0,
        description: "Golpe físico de lâminas de vento; forte contra Planta, Inseto e Lutador.",
    },
    ember: {
        type: "fire",
        category: "special",
        power: 45,
        accuracy: 100,
        priority: 0,
        description: "Lança brasas especiais; forte contra Planta, Inseto e Aço.",
    },
    flamethrower: {
        type: "fire",
        category: "special",
        power: 90,
        accuracy: 100,
        priority: 0,
        description: "Rajada intensa de fogo especial; forte contra Planta, Inseto e Aço.",
    },
    "fire-punch": {
        type: "fire",
        category: "physical",
        power: 75,
        accuracy: 100,
        priority: 0,
        description: "Soco físico envolto em chamas; forte contra Planta, Inseto e Aço.",
    },
    "ice-punch": {
        type: "ice",
        category: "physical",
        power: 75,
        accuracy: 100,
        priority: 0,
        description: "Soco físico congelante com impacto gélido.",
    },
    "thunder-punch": {
        type: "electric",
        category: "physical",
        power: 75,
        accuracy: 100,
        priority: 0,
        description: "Soco físico carregado de eletricidade; forte contra Água e Voador.",
    },
    "vine-whip": {
        type: "grass",
        category: "physical",
        power: 45,
        accuracy: 100,
        priority: 0,
        description: "Açoita o alvo com cipós; forte contra Água e Terra.",
    },
    "water-gun": {
        type: "water",
        category: "special",
        power: 45,
        accuracy: 100,
        priority: 0,
        description: "Dispara um jato de água especial; forte contra Fogo e Terra.",
    },
    thunderbolt: {
        type: "electric",
        category: "special",
        power: 90,
        accuracy: 100,
        priority: 0,
        description: "Descarga elétrica especial potente; forte contra Água e Voador.",
    },
    "iron-tail": {
        type: "steel",
        category: "physical",
        power: 75,
        accuracy: 80,
        priority: 0,
        description: "Golpeia com uma cauda metálica; forte contra Gelo, Pedra e Fada.",
    },
};
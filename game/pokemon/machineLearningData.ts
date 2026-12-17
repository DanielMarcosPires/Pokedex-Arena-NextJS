// Generated from the PokéAPI CSV tables machines.csv, items.csv, moves.csv and
// version_groups.csv at revision 8ad646541e6b13fd4a51734ea7444bfd4da224be.
// Source: https://github.com/PokeAPI/pokeapi/tree/8ad646541e6b13fd4a51734ea7444bfd4da224be/data/v2/csv
// Join machine item identifiers (tmNN, hmNN, trNN) to move and version-group
// identifiers. Identical machine lists are shared between version groups.
// Regenerate with npm run generate:machine-learning-data -- <pokeapi commit sha>.

export const VERSION_GROUP_GENERATIONS: Readonly<Record<string, number>> = {
    "red-blue": 1,
    "yellow": 1,
    "gold-silver": 2,
    "crystal": 2,
    "ruby-sapphire": 3,
    "emerald": 3,
    "firered-leafgreen": 3,
    "diamond-pearl": 4,
    "platinum": 4,
    "heartgold-soulsilver": 4,
    "black-white": 5,
    "colosseum": 3,
    "xd": 3,
    "black-2-white-2": 5,
    "x-y": 6,
    "omega-ruby-alpha-sapphire": 6,
    "sun-moon": 7,
    "ultra-sun-ultra-moon": 7,
    "lets-go-pikachu-lets-go-eevee": 7,
    "sword-shield": 8,
    "the-isle-of-armor": 8,
    "the-crown-tundra": 8,
    "brilliant-diamond-shining-pearl": 8,
    "legends-arceus": 8,
    "scarlet-violet": 9,
    "the-teal-mask": 9,
    "the-indigo-disk": 9,
    "red-green-japan": 1,
    "blue-japan": 1,
    "legends-za": 9,
    "mega-dimension": 9,
    "champions": 9
};

export type MachineLearningType = "tm" | "hm" | "tr";

interface MachineGroup {
    versionGroups: readonly string[];
    tm?: string;
    hm?: string;
    tr?: string;
}

export const MACHINE_GROUPS: readonly MachineGroup[] = [
    {
        versionGroups: ["red-blue","yellow","red-green-japan","blue-japan"],
        tm: "bide blizzard body-slam bubble-beam counter dig double-edge double-team dragon-rage dream-eater earthquake egg-bomb explosion fire-blast fissure horn-drill hyper-beam ice-beam mega-drain mega-kick mega-punch metronome mimic pay-day psychic psywave rage razor-wind reflect rest rock-slide seismic-toss self-destruct skull-bash sky-attack soft-boiled solar-beam submission substitute swift swords-dance take-down teleport thunder thunder-wave thunderbolt toxic tri-attack water-gun whirlwind",
        hm: "cut flash fly strength surf",
    },
    {
        versionGroups: ["gold-silver","crystal"],
        tm: "attract blizzard curse defense-curl detect dig double-team dragon-breath dream-eater dynamic-punch earthquake endure fire-blast fire-punch frustration fury-cutter giga-drain headbutt hidden-power hyper-beam ice-punch icy-wind iron-tail mud-slap nightmare protect psych-up psychic rain-dance rest return roar rock-smash rollout sandstorm shadow-ball sleep-talk sludge-bomb snore solar-beam steel-wing sunny-day swagger sweet-scent swift thief thunder thunder-punch toxic zap-cannon",
        hm: "cut flash fly strength surf waterfall whirlpool",
    },
    {
        versionGroups: ["ruby-sapphire","emerald","firered-leafgreen","colosseum","xd"],
        tm: "aerial-ace attract blizzard brick-break bulk-up bullet-seed calm-mind dig double-team dragon-claw earthquake facade fire-blast flamethrower focus-punch frustration giga-drain hail hidden-power hyper-beam ice-beam iron-tail light-screen overheat protect psychic rain-dance reflect rest return roar rock-tomb safeguard sandstorm secret-power shadow-ball shock-wave skill-swap sludge-bomb snatch solar-beam steel-wing sunny-day taunt thief thunder thunderbolt torment toxic water-pulse",
        hm: "cut dive flash fly rock-smash strength surf waterfall",
    },
    {
        versionGroups: ["diamond-pearl","platinum"],
        tm: "aerial-ace attract avalanche blizzard brick-break brine bulk-up bullet-seed calm-mind captivate charge-beam dark-pulse dig double-team dragon-claw dragon-pulse drain-punch dream-eater earthquake embargo endure energy-ball explosion facade false-swipe fire-blast flamethrower flash flash-cannon fling focus-blast focus-punch frustration giga-drain giga-impact grass-knot gyro-ball hail hidden-power hyper-beam ice-beam iron-tail light-screen natural-gift overheat payback pluck poison-jab protect psych-up psychic rain-dance recycle reflect rest return roar rock-polish rock-slide rock-tomb roost safeguard sandstorm secret-power shadow-ball shadow-claw shock-wave silver-wind skill-swap sleep-talk sludge-bomb snatch solar-beam stealth-rock steel-wing stone-edge substitute sunny-day swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn water-pulse will-o-wisp x-scissor",
        hm: "cut defog fly rock-climb rock-smash strength surf waterfall",
    },
    {
        versionGroups: ["heartgold-soulsilver"],
        tm: "aerial-ace attract avalanche blizzard brick-break brine bulk-up bullet-seed calm-mind captivate charge-beam dark-pulse dig double-team dragon-claw dragon-pulse drain-punch dream-eater earthquake embargo endure energy-ball explosion facade false-swipe fire-blast flamethrower flash flash-cannon fling focus-blast focus-punch frustration giga-drain giga-impact grass-knot gyro-ball hail hidden-power hyper-beam ice-beam iron-tail light-screen natural-gift overheat payback pluck poison-jab protect psych-up psychic rain-dance recycle reflect rest return roar rock-polish rock-slide rock-tomb roost safeguard sandstorm secret-power shadow-ball shadow-claw shock-wave silver-wind skill-swap sleep-talk sludge-bomb snatch solar-beam stealth-rock steel-wing stone-edge substitute sunny-day swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn water-pulse will-o-wisp x-scissor",
        hm: "cut fly rock-climb rock-smash strength surf waterfall whirlpool",
    },
    {
        versionGroups: ["black-white","black-2-white-2"],
        tm: "acrobatics aerial-ace ally-switch attract blizzard brick-break bulk-up bulldoze calm-mind charge-beam dig double-team dragon-claw dragon-tail dream-eater earthquake echoed-voice embargo energy-ball explosion facade false-swipe fire-blast flame-charge flamethrower flash flash-cannon fling focus-blast frost-breath frustration giga-impact grass-knot gyro-ball hail hidden-power hone-claws hyper-beam ice-beam incinerate light-screen low-sweep overheat payback pluck poison-jab protect psych-up psychic psyshock quash rain-dance reflect rest retaliate return roar rock-polish rock-slide rock-smash rock-tomb round safeguard sandstorm scald shadow-ball shadow-claw sky-drop sludge-bomb sludge-wave smack-down snarl solar-beam stone-edge struggle-bug substitute sunny-day swagger swords-dance taunt telekinesis thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn venoshock volt-switch wild-charge will-o-wisp work-up x-scissor",
        hm: "cut dive fly strength surf waterfall",
    },
    {
        versionGroups: ["x-y"],
        tm: "acrobatics aerial-ace attract blizzard brick-break bulk-up bulldoze calm-mind charge-beam confide dark-pulse dazzling-gleam dig double-team dragon-claw dragon-tail dream-eater earthquake echoed-voice embargo energy-ball explosion facade false-swipe fire-blast flame-charge flamethrower flash flash-cannon fling focus-blast frost-breath frustration giga-impact grass-knot gyro-ball hail hidden-power hone-claws hyper-beam ice-beam incinerate infestation light-screen low-sweep nature-power overheat payback poison-jab power-up-punch protect psych-up psychic psyshock quash rain-dance reflect rest retaliate return roar rock-polish rock-slide rock-smash rock-tomb roost round safeguard sandstorm scald shadow-ball shadow-claw sky-drop sleep-talk sludge-bomb sludge-wave smack-down snarl solar-beam steel-wing stone-edge struggle-bug substitute sunny-day swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn venoshock volt-switch wild-charge will-o-wisp x-scissor",
        hm: "cut fly strength surf waterfall",
    },
    {
        versionGroups: ["omega-ruby-alpha-sapphire"],
        tm: "acrobatics aerial-ace attract blizzard brick-break bulk-up bulldoze calm-mind charge-beam confide dark-pulse dazzling-gleam dig double-team dragon-claw dragon-tail dream-eater earthquake echoed-voice embargo energy-ball explosion facade false-swipe fire-blast flame-charge flamethrower flash flash-cannon fling focus-blast frost-breath frustration giga-impact grass-knot gyro-ball hail hidden-power hone-claws hyper-beam ice-beam incinerate infestation light-screen low-sweep nature-power overheat payback poison-jab power-up-punch protect psych-up psychic psyshock quash rain-dance reflect rest retaliate return roar rock-polish rock-slide rock-tomb roost round safeguard sandstorm scald secret-power shadow-ball shadow-claw sky-drop sleep-talk sludge-bomb sludge-wave smack-down snarl solar-beam steel-wing stone-edge struggle-bug substitute sunny-day swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn venoshock volt-switch wild-charge will-o-wisp x-scissor",
        hm: "cut dive fly rock-smash strength surf waterfall",
    },
    {
        versionGroups: ["sun-moon","ultra-sun-ultra-moon"],
        tm: "acrobatics aerial-ace attract aurora-veil blizzard brick-break brutal-swing bulk-up bulldoze calm-mind charge-beam confide dark-pulse dazzling-gleam double-team dragon-claw dragon-tail dream-eater earthquake echoed-voice embargo energy-ball explosion facade false-swipe fire-blast flame-charge flamethrower flash-cannon fling fly focus-blast frost-breath frustration giga-impact grass-knot gyro-ball hail hidden-power hyper-beam ice-beam infestation leech-life light-screen low-sweep nature-power overheat payback poison-jab protect psych-up psychic psyshock quash rain-dance reflect rest return roar rock-polish rock-slide rock-tomb roost round safeguard sandstorm scald shadow-ball shadow-claw sky-drop sleep-talk sludge-bomb sludge-wave smack-down smart-strike snarl solar-beam steel-wing stone-edge substitute sunny-day surf swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn venoshock volt-switch waterfall wild-charge will-o-wisp work-up x-scissor",
    },
    {
        versionGroups: ["lets-go-pikachu-lets-go-eevee"],
        tm: "blizzard brick-break bulk-up calm-mind dark-pulse dazzling-gleam dig dragon-pulse dragon-tail dream-eater drill-run earthquake facade fire-blast fire-punch flamethrower flash-cannon fly foul-play headbutt helping-hand hyper-beam ice-beam ice-punch iron-tail light-screen mega-drain megahorn outrage pay-day play-rough poison-jab protect psychic reflect rest rock-slide roost scald seismic-toss self-destruct shadow-ball sludge-bomb solar-beam stealth-rock substitute superpower surf taunt teleport thunder thunder-punch thunder-wave thunderbolt toxic tri-attack u-turn waterfall will-o-wisp x-scissor",
    },
    {
        versionGroups: ["sword-shield"],
        tm: "acrobatics air-slash assurance attract avalanche beat-up bounce breaking-swipe brick-break brine brutal-swing bulldoze bullet-seed charm cross-poison dig dive drain-punch draining-kiss eerie-impulse electric-terrain electroweb facade fake-tears false-swipe fire-fang fire-punch fire-spin fling fly giga-drain giga-impact grassy-terrain guard-swap hail helping-hand hex hyper-beam ice-fang ice-punch icicle-spear icy-wind imprison light-screen low-sweep magic-room magical-leaf mega-kick mega-punch misty-terrain mud-shot mystical-fire pay-day payback phantom-force pin-missile power-swap protect psychic-terrain psycho-cut rain-dance razor-shell reflect rest retaliate revenge rock-blast rock-slide rock-tomb round safeguard sand-tomb sandstorm scary-face screech self-destruct shadow-claw smart-strike snarl snore solar-beam solar-blade speed-swap steel-wing stomping-tantrum sunny-day swift tail-slap thief thunder-fang thunder-punch thunder-wave trick-room u-turn venoshock volt-switch weather-ball whirlpool will-o-wisp wonder-room",
        tr: "agility ally-switch amnesia aura-sphere baton-pass blaze-kick blizzard body-press body-slam brave-bird bug-buzz bulk-up calm-mind close-combat cosmic-power crunch dark-pulse darkest-lariat dazzling-gleam dragon-claw dragon-dance dragon-pulse drill-run earth-power earthquake electro-ball encore endure energy-ball fire-blast flamethrower flare-blitz flash-cannon focus-blast focus-energy foul-play future-sight grass-knot gunk-shot gyro-ball heat-crash heat-wave heavy-slam high-horsepower hurricane hydro-pump hyper-voice ice-beam iron-defense iron-head iron-tail leaf-blade leaf-storm leech-life liquidation low-kick megahorn metronome muddy-water nasty-plot outrage overheat play-rough poison-jab pollen-puff power-gem power-whip psychic psychic-fangs psyshock reversal scald seed-bomb shadow-ball skill-swap sleep-talk sludge-bomb sludge-wave spikes stealth-rock stone-edge stored-power substitute superpower surf swords-dance taunt throat-chop thunder thunderbolt toxic-spikes tri-attack trick uproar venom-drench waterfall wild-charge work-up x-scissor zen-headbutt",
    },
    {
        versionGroups: ["brilliant-diamond-shining-pearl"],
        tm: "aerial-ace attract avalanche blizzard brick-break brine bug-buzz bulk-up bulldoze bullet-seed calm-mind charge-beam cut dark-pulse dazzling-gleam defog dig double-team dragon-claw dragon-pulse drain-punch dream-eater earthquake endure energy-ball explosion facade false-swipe fire-blast flamethrower flash flash-cannon fling fly focus-blast focus-punch giga-drain giga-impact grass-knot gyro-ball hail hyper-beam ice-beam iron-tail light-screen low-sweep nasty-plot overheat payback pluck poison-jab protect psych-up psychic rain-dance recycle reflect rest roar rock-climb rock-polish rock-slide rock-smash rock-tomb roost safeguard sandstorm scald shadow-ball shadow-claw shock-wave skill-swap sleep-talk sludge-bomb snarl solar-beam stealth-rock steel-wing stone-edge strength substitute sunny-day surf swagger swords-dance taunt thief thunder thunder-wave thunderbolt torment toxic trick-room u-turn volt-switch water-pulse waterfall will-o-wisp work-up x-scissor",
    },
    {
        versionGroups: ["scarlet-violet"],
        tm: "acid-spray acrobatics aerial-ace agility air-cutter air-slash alluring-voice amnesia aura-sphere avalanche baton-pass blast-burn blizzard body-press body-slam brave-bird breaking-swipe brick-break bug-bite bug-buzz bulk-up bulldoze bullet-seed burning-jealousy calm-mind charge charge-beam charm chilling-water close-combat coaching confuse-ray crunch curse dark-pulse dazzling-gleam dig disarming-voice double-edge draco-meteor dragon-cheer dragon-claw dragon-dance dragon-pulse dragon-tail drain-punch draining-kiss drill-run dual-wingbeat earth-power earthquake eerie-impulse electric-terrain electro-ball electroweb encore endeavor endure energy-ball expanding-force facade fake-tears false-swipe feather-dance fire-blast fire-fang fire-pledge fire-punch fire-spin flame-charge flamethrower flare-blitz flash-cannon fling flip-turn fly focus-blast focus-punch foul-play frenzy-plant future-sight giga-drain giga-impact grass-knot grass-pledge grassy-glide grassy-terrain gravity gunk-shot gyro-ball hard-press haze heat-crash heat-wave heavy-slam helping-hand hex high-horsepower hurricane hydro-cannon hydro-pump hyper-beam hyper-voice ice-beam ice-fang ice-punch ice-spinner icicle-spear icy-wind imprison iron-defense iron-head knock-off lash-out leaf-storm leech-life light-screen liquidation low-kick low-sweep lunge magical-leaf metal-claw metal-sound meteor-beam metronome misty-explosion misty-terrain mud-shot mud-slap muddy-water nasty-plot night-shade outrage overheat pain-split petal-blizzard phantom-force play-rough poison-jab poison-tail pollen-puff poltergeist pounce power-gem protect psybeam psych-up psychic psychic-fangs psychic-noise psychic-terrain psyshock rain-dance reflect rest reversal roar rock-blast rock-slide rock-tomb sand-tomb sandstorm scald scale-shot scary-face scorching-sands seed-bomb shadow-ball shadow-claw skill-swap skitter-smack sleep-talk sludge-bomb sludge-wave smack-down smart-strike snarl snowscape solar-beam solar-blade spikes spite stealth-rock steel-beam stomping-tantrum stone-edge stored-power struggle-bug substitute sunny-day super-fang supercell-slam surf swift swords-dance tailwind take-down taunt temper-flare tera-blast thief throat-chop thunder thunder-fang thunder-punch thunder-wave thunderbolt toxic toxic-spikes trailblaze trick trick-room triple-axel u-turn upper-hand uproar vacuum-wave venoshock volt-switch water-pledge water-pulse waterfall weather-ball whirlpool wild-charge will-o-wisp x-scissor zen-headbutt",
    },
    {
        versionGroups: ["the-teal-mask"],
        tm: "baton-pass bug-bite burning-jealousy charge dual-wingbeat fire-punch flip-turn focus-punch grassy-glide gravity gyro-ball haze heat-crash high-horsepower ice-punch icicle-spear knock-off lash-out lunge misty-explosion poltergeist roar sand-tomb scald scale-shot smack-down solar-blade spite steel-beam super-fang thunder-punch toxic uproar vacuum-wave weather-ball",
    },
    {
        versionGroups: ["the-indigo-disk"],
        tm: "acid-spray alluring-voice amnesia aura-sphere blast-burn blizzard body-press brave-bird breaking-swipe bug-buzz bulk-up calm-mind charm coaching crunch curse dark-pulse double-edge dragon-cheer dragon-claw dragon-dance dragon-pulse dragon-tail drill-run dual-wingbeat earth-power earthquake electric-terrain electroweb endeavor energy-ball expanding-force feather-dance fire-blast fire-pledge fire-punch flamethrower flare-blitz flash-cannon flip-turn focus-blast frenzy-plant future-sight giga-drain grass-knot grass-pledge grassy-glide grassy-terrain hard-press haze heat-wave heavy-slam helping-hand hex high-horsepower hurricane hydro-cannon hydro-pump hyper-beam hyper-voice ice-beam ice-punch ice-spinner icicle-spear icy-wind iron-defense iron-head knock-off leaf-storm light-screen liquidation low-sweep lunge metal-sound meteor-beam misty-explosion misty-terrain muddy-water nasty-plot outrage overheat pain-split petal-blizzard play-rough poison-jab pollen-puff protect psych-up psychic-fangs psychic-noise psychic-terrain rain-dance reflect rock-blast rock-slide sandstorm scald scale-shot scorching-sands skitter-smack sludge-bomb sludge-wave smart-strike snarl snowscape solar-beam solar-blade stone-edge stored-power substitute sunny-day supercell-slam swords-dance tailwind taunt temper-flare tera-blast throat-chop thunder thunder-punch thunder-wave thunderbolt trick trick-room triple-axel u-turn upper-hand water-pledge waterfall weather-ball whirlpool will-o-wisp zen-headbutt",
    },
    {
        versionGroups: ["legends-za"],
        tm: "acid-spray aerial-ace agility ancient-power blast-burn blaze-kick blizzard body-slam brick-break bulk-up bulldoze bullet-seed calm-mind charge-beam chilling-water circle-throw close-combat comet-punch crunch curse dark-pulse dazzling-gleam dig discharge double-edge double-hit double-team draco-meteor dragon-claw dragon-pulse drain-punch dream-eater dual-chop dual-wingbeat earth-power earthquake electroweb endure energy-ball facade fake-out false-swipe fire-blast fire-fang fire-punch fire-spin first-impression fissure flame-charge flamethrower flare-blitz flash-cannon flip-turn fly focus-blast frenzy-plant frost-breath future-sight giga-drain giga-impact gunk-shot headbutt heal-block heat-wave hurricane hydro-cannon hydro-pump hyper-beam hyper-voice ice-beam ice-fang ice-punch icicle-spear icy-wind iron-defense iron-head iron-tail knock-off light-screen liquidation low-sweep magnet-bomb meteor-beam metronome mimic mud-shot muddy-water nasty-plot night-slash ominous-wind outrage overheat pay-day petal-dance play-rough poison-fang poison-jab power-gem power-up-punch protect psychic psychic-fangs psyshock razor-wind reflect roar rock-slide rock-smash rock-tomb safeguard scald scale-shot scorching-sands seed-bomb self-destruct shadow-ball shadow-claw shadow-punch sheer-cold silver-wind sing skull-bash sky-attack sludge-bomb solar-beam solar-blade spikes stealth-rock steel-beam stone-edge storm-throw substitute surf swagger swift swords-dance taunt thunder thunder-fang thunder-punch thunder-wave thunderbolt torment toxic toxic-spikes trailblaze tri-attack triple-axel u-turn vacuum-wave volt-switch water-pulse waterfall whirlpool whirlwind wild-charge will-o-wisp work-up x-scissor zen-headbutt",
    },
    {
        versionGroups: ["mega-dimension"],
        tm: "acid-spray ancient-power blast-burn blaze-kick charge-beam chilling-water circle-throw comet-punch double-hit drain-punch dream-eater dual-chop dual-wingbeat facade fake-out false-swipe first-impression fissure flame-charge frenzy-plant frost-breath hydro-cannon icicle-spear low-sweep magnet-bomb meteor-beam mimic muddy-water ominous-wind pay-day petal-dance poison-fang psychic-fangs razor-wind scald scale-shot scorching-sands seed-bomb shadow-punch sheer-cold silver-wind sing skull-bash sky-attack solar-blade steel-beam storm-throw swagger torment trailblaze tri-attack triple-axel vacuum-wave",
    },
];

export type BattleStatusAudioKey =
    | "poison"
    | "bad-poison"
    | "burn"
    | "paralysis"
    | "sleep"
    | "freeze";

export interface MoveAudioSource {
    id?: string;
    name?: string;
    audioFile?: string;
    sfx?: string;
}

const GEN3_MOVES_BASE_PATH =
    "/audio/Sounds_Effects/GEN 3 SFX - Attack Moves - RSE, FR, LG";

const SOUND_EFFECTS_BASE_PATH = "/audio/Sounds_Effects";

const HIT_EFFECTIVENESS_FILES = {
    superEffective: `${SOUND_EFFECTS_BASE_PATH}/hit-super-effective.mp3`,
    normal: `${SOUND_EFFECTS_BASE_PATH}/Hit Normal Damage.mp3`,
    weak: `${SOUND_EFFECTS_BASE_PATH}/Hit Weak Not Very Effective.mp3`,
};

const BATTLE_SYSTEM_AUDIO_FILES = {
    faint: `${GEN3_MOVES_BASE_PATH}/In-Battle Faint No Health.mp3`,
    healHp: `${GEN3_MOVES_BASE_PATH}/In-Battle Heal HP Restore.mp3`,
    healthLow: `${GEN3_MOVES_BASE_PATH}/In-Battle Health Low.mp3`,
    healthLowLoop: `${GEN3_MOVES_BASE_PATH}/In-Battle Health Low Loop.mp3`,
    statFallDown: `${GEN3_MOVES_BASE_PATH}/Stat Fall Down.mp3`,
    statRiseUp: `${GEN3_MOVES_BASE_PATH}/Stat Rise Up.mp3`,
    statusConfused: `${GEN3_MOVES_BASE_PATH}/Status Confused.mp3`,
};

/**
 * Mapeamento completo de golpes (incluindo multi-hit 1hit/2hits, part 1/2, turn damage e variações).
 */
const CUSTOM_MOVE_FILES: Record<string, string | string[]> = {
    absorb: ["Absorb part 1.mp3", "Absorb part 2.mp3", "Absorb.mp3"],
    "acid-armor": "Acid Armor.mp3",
    acid: "Acid.mp3",
    "aerial-ace": "Aerial Ace.mp3",
    aeroblast: "Aeroblast.mp3",
    agility: "Agility.mp3",
    "air-cutter": "Air Cutter.mp3",
    amnesia: "Amnesia.mp3",
    "ancient-power": "Ancient Power.mp3",
    "arm-thrust": ["Arm Thrust 1hit.mp3", "Arm Thrust 2hits.mp3"],
    aromatherapy: ["Aromatherapy part 1.mp3", "Aromatherapy part 2.mp3", "Aromatherapy.mp3"],
    assist: "Assist.mp3",
    astonish: "Astonish.mp3",
    attract: ["Attract part 1.mp3", "Attract part 2.mp3", "Attract.mp3"],
    "aurora-beam": "Aurora Beam.mp3",
    barrage: ["Barrage 1hit.mp3", "Barrage 2hits.mp3"],
    barrier: "Barrier.mp3",
    "baton-pass": "Baton Pass.mp3",
    "beat-up": "Beat Up.mp3",
    "belly-drum": "Belly Drum.mp3",
    bide: "Bide.mp3",
    bind: ["Bind.mp3", "Bind turn damage.mp3"],
    bite: "Bite.mp3",
    "blast-burn": "Blast Burn.mp3",
    "blaze-kick": "Blaze Kick.mp3",
    blizzard: ["Blizzard part 1.mp3", "Blizzard part 2.mp3", "Blizzard.mp3"],
    block: "Block.mp3",
    "body-slam": "Body Slam.mp3",
    "bone-club": "Bone Club.mp3",
    "bone-rush": ["Bone Rush 1hit.mp3", "Bone Rush 2hits.mp3"],
    bonemerang: "Bonemerang 1hit.mp3",
    "bubble-beam": ["Bubble Beam part 1.mp3", "Bubble Beam part 2.mp3", "Bubble Beam.mp3"],
    bubble: ["Bubble part 1.mp3", "Bubble part 2.mp3", "Bubble.mp3"],
    "bulk-up": "Bulk Up.mp3",
    "bullet-seed": ["Bullet Seed 1hit.mp3", "Bullet Seed 2hits.mp3"],
    "calm-mind": "Calm Mind.mp3",
    camouflage: "Camouflage.mp3",
    charge: "Charge.mp3",
    charm: "Charm.mp3",
    clamp: "Clamp.mp3",
    "comet-punch": ["Comet Punch 1hit.mp3", "Comet Punch 2hits.mp3"],
    "confuse-ray": ["Confuse Ray part 1.mp3", "Confuse Ray part 2.mp3", "Confuse Ray.mp3"],
    confusion: "Confusion.mp3",
    constrict: "Constrict.mp3",
    conversion: "Conversion.mp3",
    "conversion-2": "Conversion 2.mp3",
    "cosmic-power": "Cosmic Power.mp3",
    "cotton-spore": "Cotton Spore.mp3",
    counter: "Counter.mp3",
    covet: "Covet part 1.mp3",
    "cross-chop": "Cross Chop.mp3",
    crunch: "Crunch.mp3",
    "crush-claw": "Crush Claw.mp3",
    curse: "Curse.mp3",
    cut: "Cut.mp3",
    "defense-curl": "Defense Curl.mp3",
    "destiny-bond": ["Destiny Bond part 1.mp3", "Destiny Bond part 2.mp3", "Destiny Bond.mp3"],
    detect: "Detect.mp3",
    dig: ["Dig part 1.mp3", "Dig part 2.mp3", "Dig.mp3"],
    disable: "Disable.mp3",
    dive: ["Dive part 1.mp3", "Dive part 2.mp3", "Dive.mp3"],
    "dizzy-punch": "Dizzy Punch.mp3",
    "doom-desire": "Doom Desire.mp3",
    "double-edge": ["Double Edge.mp3", "Double-Edge.mp3"],
    "double-kick": ["Double Kick 1hit.mp3", "Double Kick 2hits.mp3"],
    "double-slap": ["Double Slap 1hit.mp3", "Double Slap 2hits.mp3"],
    "double-team": "Double Team.mp3",
    "dragon-breath": "Dragon Breath.mp3",
    "dragon-claw": "Dragon Claw.mp3",
    "dragon-dance": "Dragon Dance.mp3",
    "dragon-rage": ["Dragon Rage part 1.mp3", "Dragon Rage part 2.mp3"],
    explosion: "Explosion.mp3",
    extrasensory: "Extrasensory.mp3",
    "extreme-speed": "Extreme Speed.mp3",
    facade: "Facade.mp3",
    "fake-out": "Fake Out.mp3",
    "fake-tears": "Fake Tears.mp3",
    "false-swipe": "False Swipe.mp3",
    "feather-dance": "Feather Dance.mp3",
    "feint-attack": "Feint Attack.mp3",
    "fire-blast": "Fire Blast.mp3",
    "fire-punch": "Fire Punch.mp3",
    "fire-spin": ["Fire Spin.mp3", "Fire Spin turn damage.mp3"],
    fissure: "Fissure.mp3",
    flail: "Flail.mp3",
    "flame-wheel": ["Flame Wheel part 1.mp3", "Flame Wheel part 2.mp3", "Flame Wheel.mp3"],
    flamethrower: "Flamethrower.mp3",
    flash: "Flash.mp3",
    flatter: "Flatter.mp3",
    glare: ["Glare part 1.mp3", "Glare part 2.mp3", "Glare.mp3"],
    "grass-whistle": "Grass Whistle.mp3",
    growl: "Growl.mp3",
    growth: "Growth.mp3",
    grudge: ["Grudge part 1.mp3", "Grudge part 2.mp3", "Grudge.mp3"],
    guillotine: "Guillotine.mp3",
    gust: "Gust.mp3",
    hail: ["Hail.mp3", "Hail turn damage.mp3"],
    harden: ["Harden part 1.mp3", "Harden part 2.mp3", "Harden.mp3"],
    haze: "Haze.mp3",
    headbutt: "Headbutt.mp3",
    "heal-bell": ["Heal Bell part 1.mp3", "Heal Bell part 2.mp3", "Heal Bell.mp3"],
    "hydro-cannon": "Hydro Cannon.mp3",
    "hydro-pump": "Hydro Pump.mp3",
    "hyper-beam": "Hyper Beam.mp3",
    "hyper-fang": "Hyper Fang.mp3",
    "hyper-voice": "Hyper Voice.mp3",
    hypnosis: "Hypnosis.mp3",
    "ice-ball": "Ice Ball.mp3",
    "ice-beam": ["Ice Beam part 1.mp3", "Ice Beam part 2.mp3", "Ice Beam.mp3"],
    "ice-punch": "Ice Punch.mp3",
    "icicle-spear": ["Icicle Spear 1hit.mp3", "Icicle Spear 2hits.mp3"],
    "icy-wind": ["Icy Wind part 1.mp3", "Icy Wind part 2.mp3", "Icy Wind.mp3"],
    imprison: "Imprison.mp3",
    leer: "Leer.mp3",
    lick: "Lick.mp3",
    "light-screen": "Light Screen.mp3",
    "lock-on": ["Lock On.mp3", "Lock-On.mp3"],
    "lovely-kiss": "Lovely Kiss.mp3",
    "low-kick": "Low Kick.mp3",
    "luster-purge": "Luster Purge.mp3",
    "mach-punch": "Mach Punch.mp3",
    "magic-coat": "Magic Coat.mp3",
    "magical-leaf": ["Magical Leaf part 1.mp3", "Magical Leaf part 2.mp3", "Magical Leaf.mp3"],
    magnitude: "Magnitude.mp3",
    "mean-look": "Mean Look.mp3",
    meditate: "Meditate.mp3",
    "mega-drain": ["Mega Drain part 1.mp3", "Mega Drain part 2.mp3", "Mega Drain.mp3"],
    "mega-kick": "Mega Kick.mp3",
    "mega-punch": "Mega Punch.mp3",
    megahorn: "Megahorn.mp3",
    mist: "Mist.mp3",
    moonlight: ["Moonlight part 1.mp3", "Moonlight part 2.mp3", "Moonlight.mp3"],
    "morning-sun": ["Morning Sun part 1.mp3", "Morning Sun part 2.mp3", "Morning Sun.mp3"],
    "mud-shot": "Mud Shot.mp3",
    "mud-slap": "Mud Slap.mp3",
    "mud-sport": "Mud Sport.mp3",
    "muddy-water": "Muddy Water.mp3",
    "needle-arm": "Needle Arm.mp3",
    "night-shade": "Night Shade.mp3",
    nightmare: "Nightmare.mp3",
    octazooka: "Octazooka.mp3",
    "odor-sleuth": "Odor Sleuth.mp3",
    outrage: "Outrage.mp3",
    overheat: "Overheat.mp3",
    "pain-split": "Pain Split.mp3",
    "pay-day": "Pay Day.mp3",
    peck: "Peck.mp3",
    "perish-song": "Perish Song.mp3",
    "petal-dance": ["Petal Dance part 1.mp3", "Petal Dance part 2.mp3", "Petal Dance.mp3"],
    "pin-missile": ["Pin Missile 1hit.mp3", "Pin Missile 2hits.mp3"],
    "poison-fang": "Poison Fang.mp3",
    "poison-gas": ["Poison Gas part 1.mp3", "Poison Gas part 2.mp3", "Poison Gas.mp3"],
    "poison-powder": ["Poison Powder part 1.mp3", "Poison Powder part 2.mp3", "Poison Powder.mp3"],
    "poison-sting": "Poison Sting.mp3",
    "poison-tail": "Poison Tail.mp3",
    pound: "Pound.mp3",
    "powder-snow": ["Powder Snow part 1.mp3", "Powder Snow part 2.mp3", "Powder Snow.mp3"],
    present: ["Present part 1.mp3", "Present part 2.mp3", "Present damage.mp3", "Present heal.mp3"],
    protect: "Protect.mp3",
    psybeam: "Psybeam.mp3",
    "psych-up": ["Psych Up part 1.mp3", "Psych Up part 2.mp3", "Psych Up.mp3"],
    psywave: "Psywave.mp3",
    pursuit: "Pursuit.mp3",
    "quick-attack": "Quick Attack.mp3",
    rage: "Rage.mp3",
    "rain-dance": "Rain Dance.mp3",
    "rapid-spin": "Rapid Spin.mp3",
    "razor-leaf": ["Razor Leaf part 1.mp3", "Razor Leaf part 2.mp3", "Razor Leaf.mp3"],
    "razor-wind": "Razor Wind.mp3",
    recover: ["Recover part 1.mp3", "Recover part 2.mp3", "Recover.mp3"],
    recycle: ["Recycle part 1.mp3", "Recycle part 2.mp3", "Recycle.mp3"],
    reflect: "Reflect.mp3",
    refresh: "Refresh.mp3",
    rest: "Rest.mp3",
    return: ["Return part 1.mp3", "Return part 2.mp3"],
    "rock-slide": "Rock Slide.mp3",
    "rock-smash": "Rock Smash.mp3",
    "rock-throw": "Rock Throw.mp3",
    "rock-tomb": "Rock Tomb.mp3",
    "role-play": "Role Play.mp3",
    "rolling-kick": "Rolling Kick.mp3",
    rollout: ["Rollout part 1.mp3", "Rollout part 2.mp3", "Rollout.mp3"],
    "sacred-fire": ["Sacred Fire part 1.mp3", "Sacred Fire part 2.mp3", "Sacred Fire.mp3"],
    safeguard: "Safeguard.mp3",
    "sand-attack": "Sand Attack.mp3",
    "sand-tomb": ["Sand Tomb.mp3", "Sand Tomb turn damage.mp3"],
    sandstorm: "Sandstorm.mp3",
    "scary-face": "Scary Face.mp3",
    scratch: "Scratch.mp3",
    screech: "Screech.mp3",
    "secret-power": "Secret Power.mp3",
    "sludge-bomb": "Sludge Bomb.mp3",
    sludge: "Sludge.mp3",
    "smelling-salts": "Smelling Salts.mp3",
    smog: "Smog.mp3",
    smokescreen: ["Smokescreen part 1.mp3", "Smokescreen part 2.mp3", "Smokescreen.mp3"],
    snatch: "Snatch.mp3",
    snore: "Snore.mp3",
    "soft-boiled": ["Soft Boiled part 1.mp3", "Soft Boiled part 2.mp3", "Soft Boiled.mp3"],
    "solar-beam": ["Solar Beam part 1.mp3", "Solar Beam part 2.mp3", "Solar Beam.mp3"],
    "sonic-boom": "Sonic Boom.mp3",
    spark: "Spark.mp3",
    "spider-web": "Spider Web.mp3",
    "spike-cannon": ["Spike Cannon 1hit.mp3", "Spike Cannon 2hits.mp3"],
    spikes: "Spikes.mp3",
    "steel-wing": "Steel Wing.mp3",
    stockpile: "Stockpile.mp3",
    stomp: "Stomp.mp3",
    strength: "Strength.mp3",
    "string-shot": "String Shot.mp3",
    struggle: "Struggle.mp3",
    "stun-spore": ["Stun Spore part 1.mp3", "Stun Spore part 2.mp3", "Stun Spore.mp3"],
    submission: "Submission.mp3",
    substitute: "Substitute.mp3",
    "sunny-day": "Sunny Day.mp3",
    "super-fang": "Super Fang part 1.mp3",
    swagger: "Swagger.mp3",
    swallow: "Swallow.mp3",
    "sweet-kiss": ["Sweet Kiss part 1.mp3", "Sweet Kiss part 2.mp3", "Sweet Kiss.mp3"],
    "sweet-scent": "Sweet Scent.mp3",
    swift: "Swift.mp3",
    "swords-dance": "Swords Dance.mp3",
    synthesis: ["Synthesis part 1.mp3", "Synthesis part 2.mp3", "Synthesis.mp3"],
    tackle: "Tackle.mp3",
    "tail-glow": "Tail Glow.mp3",
    "tail-whip": "Tail Whip.mp3",
    "take-down": "Take Down.mp3",
    taunt: "Taunt.mp3",
    "teeter-dance": "Teeter Dance.mp3",
    teleport: "Teleport.mp3",
    thief: "Thief.mp3",
    thrash: "Thrash.mp3",
    "thunder-shock": "Thunder Shock.mp3",
    "thunder-wave": ["Thunder Wave part 1.mp3", "Thunder Wave part 2.mp3", "Thunder Wave.mp3"],
    thunder: ["Thunder part 1.mp3", "Thunder part 2.mp3", "Thunder.mp3"],
    thunderbolt: ["Thunderbolt part 1.mp3", "Thunderbolt part 2.mp3", "Thunderbolt.mp3"],
    tickle: ["Tickle part 1.mp3", "Tickle part 2.mp3", "Tickle.mp3"],
    torment: "Torment.mp3",
    toxic: "Toxic.mp3",
    transform: "Transform.mp3",
    "tri-attack": "Tri Attack.mp3",
    trick: "Trick.mp3",
    "triple-kick": ["Triple Kick 1hit.mp3", "Triple Kick 2hits.mp3"],
    twineedle: ["Twineedle 1hit.mp3", "Twineedle 2hits.mp3"],
    twister: "Twister.mp3",
    "water-sport": "Water Sport.mp3",
    "water-spout": ["Water Spout part 1.mp3", "Water Spout part 2.mp3", "Water Spout.mp3"],
    waterfall: ["Waterfall part 1.mp3", "Waterfall part 2.mp3", "Waterfall.mp3"],
    "weather-ball": "Weather Ball.mp3",
    whirlpool: ["Whirlpool.mp3", "Whirlpool turn damage.mp3"],
    whirlwind: "Whirlwind.mp3",
    "will-o-wisp": ["Will O Wisp.mp3", "Will-O-Wisp.mp3"],
    "wing-attack": "Wing Attack.mp3",
    wish: ["Wish part 1.mp3", "Wish part 2.mp3", "Wish.mp3"],
    withdraw: "Withdraw.mp3",
    wrap: ["Wrap.mp3", "Wrap turn damage.mp3"],
    yawn: "Yawn.mp3",
    "zap-cannon": "Zap Cannon.mp3",
};

/**
 * Mapeamento de condições de status / veneno para os ficheiros Status *.mp3 e golpes relacionados.
 */
const STATUS_AUDIO_FILES: Partial<Record<BattleStatusAudioKey, string | string[]>> = {
    poison: ["Status Poisoned.mp3", "Poison Powder.mp3", "Acid.mp3"],
    "bad-poison": ["Status Poisoned.mp3", "Toxic.mp3", "Poison Powder.mp3"],
    burn: ["Status Burned.mp3", "Will O Wisp.mp3", "Ember.mp3"],
    paralysis: ["Status Paralyzed.mp3", "Thunder Wave.mp3", "Stun Spore.mp3"],
    sleep: ["Status Sleep.mp3", "Sleep Powder.mp3", "Spore.mp3", "Hypnosis.mp3"],
    freeze: ["Status Frozen.mp3", "Ice Beam.mp3", "Powder Snow.mp3"],
};

const SMALL_WORDS = new Set(["of", "the", "and", "in", "on", "to", "a", "an"]);

export function normalizeAudioSlug(value: string): string {
    return (value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function slugToTitleCaseWords(slug: string, joiner: string): string {
    const words = slug.split("-").filter(Boolean);
    if (!words.length) return "";

    const formatted = words.map((word, index) => {
        if (index > 0 && SMALL_WORDS.has(word)) {
            return word;
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
    });

    return `${formatted.join(joiner)}.mp3`;
}

function toFullAudioPath(fileOrPath: string): string {
    if (!fileOrPath) return "";
    if (fileOrPath.startsWith("/")) return fileOrPath;
    return `${GEN3_MOVES_BASE_PATH}/${fileOrPath}`;
}

function buildAutoCandidatesFromSlug(slug: string): string[] {
    if (!slug) return [];

    const spaceTitle = slugToTitleCaseWords(slug, " ");
    const baseTitleNoExt = spaceTitle.replace(/\.mp3$/i, "");
    const hyphenTitle = slugToTitleCaseWords(slug, "-");
    const rawSpace = `${slug.replace(/-/g, " ")}.mp3`;
    const rawHyphen = `${slug}.mp3`;
    const part1Space = `${baseTitleNoExt} part 1.mp3`;
    const hit1Space = `${baseTitleNoExt} 1hit.mp3`;
    const hit2Space = `${baseTitleNoExt} 2hits.mp3`;

    const uniqueFiles = Array.from(
        new Set(
            [
                spaceTitle,
                hit1Space,
                hit2Space,
                part1Space,
                hyphenTitle,
                rawSpace,
                rawHyphen,
            ].filter(Boolean)
        )
    );

    return uniqueFiles.map(toFullAudioPath);
}

function stripTrailingNumericSuffix(slug: string): string {
    return slug
        .replace(/-(?:\d+|0|1hit|2hits|part-1|part-2)$/i, "")
        .replace(/-+$/g, "");
}

function resolveMoveCandidates(moveOrNameOrId: string | MoveAudioSource): string[] {
    if (typeof moveOrNameOrId === "object" && moveOrNameOrId !== null) {
        const direct = moveOrNameOrId.audioFile || moveOrNameOrId.sfx;
        if (direct) {
            return [toFullAudioPath(direct)];
        }
    }

    const rawSources: string[] =
        typeof moveOrNameOrId === "string"
            ? [moveOrNameOrId]
            : [moveOrNameOrId?.name || "", moveOrNameOrId?.id || ""].filter(Boolean);

    const allCandidates: string[] = [];

    for (const rawKey of rawSources) {
        const baseSlug = normalizeAudioSlug(rawKey);
        if (!baseSlug) continue;

        const cleanedSlug = stripTrailingNumericSuffix(baseSlug);
        const slugsToTry = Array.from(new Set([baseSlug, cleanedSlug].filter(Boolean)));

        for (const slug of slugsToTry) {
            const custom = CUSTOM_MOVE_FILES[slug];
            if (custom) {
                const customList = (Array.isArray(custom) ? custom : [custom]).map(toFullAudioPath);
                allCandidates.push(...customList);
            }
            allCandidates.push(...buildAutoCandidatesFromSlug(slug));
        }
    }

    return Array.from(new Set(allCandidates));
}

function resolveStatusMp3Paths(status: BattleStatusAudioKey): string[] {
    const entry = STATUS_AUDIO_FILES[status];
    if (!entry) return [];

    const list = Array.isArray(entry) ? entry : [entry];
    return list.map(toFullAudioPath);
}

function tryPlaySingleAudio(src: string, volume: number): Promise<boolean> {
    if (typeof Audio === "undefined" || !src) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
        const encodedSrc = encodeURI(src);
        const audio = new Audio(encodedSrc);
        audio.volume = Math.max(0, Math.min(1, volume));

        let settled = false;
        const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
        };

        audio.addEventListener("playing", () => finish(true), { once: true });
        audio.addEventListener("ended", () => finish(true), { once: true });
        audio.addEventListener("error", () => finish(false), { once: true });

        void audio.play().catch(() => {
            finish(false);
        });
    });
}

export async function playAudioFile(src: string, volume = 0.8): Promise<void> {
    await tryPlaySingleAudio(src, volume);
}

export async function playAudioWithFallback(
    candidates: string[],
    volume = 0.8
): Promise<boolean> {
    for (const candidate of candidates) {
        const played = await tryPlaySingleAudio(candidate, volume);
        if (played) {
            return true;
        }
    }
    console.warn("[SFX] Nenhum áudio tocou para os candidatos:", candidates);
    return false;
}

export async function playAudioSequence(
    sources: string[],
    volume = 0.8,
    gapMs = 40
): Promise<void> {
    for (let i = 0; i < sources.length; i++) {
        await playAudioFile(sources[i], volume);
        if (i < sources.length - 1 && gapMs > 0) {
            await new Promise((r) => setTimeout(r, gapMs));
        }
    }
}

export function playHitEffectivenessAudio(
    effectiveness: number,
    volume = 0.8
): void {
    if (effectiveness <= 0) return;
    if (effectiveness > 1) {
        void playAudioFile(
            HIT_EFFECTIVENESS_FILES.superEffective,
            Math.min(1, volume + 0.1)
        );
    } else if (effectiveness < 1) {
        void playAudioFile(HIT_EFFECTIVENESS_FILES.weak, volume);
    } else {
        void playAudioFile(HIT_EFFECTIVENESS_FILES.normal, volume * 0.85);
    }
}

export function playMoveAudio(
    moveOrNameOrId: string | MoveAudioSource,
    volume = 0.8
): boolean {
    const candidates = resolveMoveCandidates(moveOrNameOrId);
    if (!candidates.length) return false;

    void playAudioWithFallback(candidates, volume);
    return true;
}

export function playMoveAudioFullSequence(
    moveOrNameOrId: string | MoveAudioSource,
    volume = 0.8
): boolean {
    const candidates = resolveMoveCandidates(moveOrNameOrId);
    if (!candidates.length) return false;

    if (candidates.length > 1 && candidates[1].includes(" part 2.mp3")) {
        void playAudioSequence(candidates, volume);
    } else {
        void playAudioWithFallback(candidates, volume);
    }
    return true;
}

export function playStatusAudio(
    status: BattleStatusAudioKey,
    volume = 0.8
): boolean {
    const paths = resolveStatusMp3Paths(status);
    if (!paths.length) return false;

    void playAudioWithFallback(paths, volume);
    return true;
}

export function playConfusedStatusAudio(volume = 0.8): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.statusConfused, volume);
}

export function playStatChangeAudio(raised: boolean, volume = 0.75): void {
    void playAudioFile(
        raised
            ? BATTLE_SYSTEM_AUDIO_FILES.statRiseUp
            : BATTLE_SYSTEM_AUDIO_FILES.statFallDown,
        volume
    );
}

export function playFaintAudio(volume = 0.85): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.faint, volume);
}

export function playHealHpAudio(volume = 0.8): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.healHp, volume);
}

export function playLowHealthAudio(loop = false, volume = 0.65): void {
    void playAudioFile(
        loop
            ? BATTLE_SYSTEM_AUDIO_FILES.healthLowLoop
            : BATTLE_SYSTEM_AUDIO_FILES.healthLow,
        volume
    );
}
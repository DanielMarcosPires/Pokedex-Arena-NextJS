import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { jiti } from "./project.ts";
import { Battle, toID } from "@pkmn/sim";
import type { Engine } from "../game/engine/core/Engine";
import type { BattleCombatant } from "../game/battle/BattleStats";
import type { SimulatorRequest } from "../game/battle/simulator/pokemonShowdownSimulator";
import type { RoomMessageHandlers } from "../game/online/protocol/roomMessages";
import type { ActiveOnlineRoomSession } from "../game/online/session/roomValidation";
import { BattleSession, EMPTY_REQUEST, isBattleRequest } from "../game/online/protocol/battleSession.ts";

const { PokemonShowdownSimulator } = jiti("../game/battle/simulator/pokemonShowdownSimulator") as typeof import("../game/battle/simulator/pokemonShowdownSimulator");
const { BattleScene } = jiti("../game/scenes/battle/BattleScene") as typeof import("../game/scenes/battle/BattleScene");
const { toPokemonSet } = jiti("../game/battle/simulator/pokemonShowdownTeamBuilder") as typeof import("../game/battle/simulator/pokemonShowdownTeamBuilder");
const { mapRequestPartyIndexes } = jiti("../components/game/online/battle/requests/onlinePartyRequestMapping") as typeof import("../components/game/online/battle/requests/onlinePartyRequestMapping");
const { dispatchRoomMessage } = jiti("../game/online/protocol/roomMessages") as typeof import("../game/online/protocol/roomMessages");
const { INITIAL_HUD } = jiti("../components/game/battle-hud/types") as typeof import("../components/game/battle-hud/types");

function member(name: string, move = "protect"): BattleCombatant {
    return { name, species: name, moves: [{ id: move, name: move }], ability: "Pressure",
        currentHp: 100, maxHp: 100, types: ["normal"], spriteUrl: "" } as BattleCombatant;
}

const ownerParty = [member("Pikachu", "explosion"), member("Raichu"), member("Pikachu")];
const guestParty = [member("Gengar"), member("Dusclops")];
const ruleset = { format: "doubles", generation: 9, level: 50 } as const;
const setup = { ownerParty, guestParty, ruleset };

class TestScene extends BattleScene {
    sent: string[] = [];
    received: string[] = [];

    constructor(party = ownerParty) {
        super({ events: { emit() {} } } as unknown as Engine, party, guestParty,
            { ruleset, playerName: "Owner", enemyName: "Guest", remoteOpponent: true });
        this.resetBattleState();
        this.introTimer = 0;
        this.simulator.choose = async value => { this.sent.push(value); };
        this.simulator.chooseOpponent = async value => { this.received.push(value); };
    }

    request(value: SimulatorRequest) { this.handleSimulatorRequest(value); }
    remote(value: SimulatorRequest) { this.handleRemoteOpponentRequest(value); }
    protocol(line: string) { this.handleSimulatorProtocol(line); }
    get stage() { return this.phase; }
    get slots() { return this.activePlayerIndexes; }
    get targets() { return this.targetOptions.map(t => Number(t.choice)); }
}

async function simulate(party: BattleCombatant[]) {
    const sim = new Battle({ formatid: toID("gen9doublescustomgame"), seed: "1,2,3,4" });
    const sets = (side: BattleCombatant[]) => Promise.all(side.map((p, i) => toPokemonSet(p, 9, 50, i)));
    sim.setPlayer("p1", { name: "Owner", team: await sets(party) });
    sim.setPlayer("p2", { name: "Guest", team: await sets(guestParty) });
    sim.makeChoices("team " + party.map((_, i) => i + 1).join(""), "team 12");
    return { sim, request: (): SimulatorRequest => JSON.parse(JSON.stringify(sim.p1.activeRequest)) };
}

test("a same-name replacement remains identifiable after a real Showdown switch", async () => {
    const { sim, request } = await simulate(ownerParty);
    const scene = new TestScene();
    sim.makeChoices("move 1, move 1", "move 1, move 1");
    const forced = request();
    assert.deepEqual(forced.forceSwitch, [true, false]);
    scene.request(forced);
    assert.equal(scene.stage, "switching");
    scene.switchPlayerPokemon(2);
    assert.deepEqual(scene.sent, ["switch 3, pass"]);
    sim.makeChoices(scene.sent[0], "");
    const next = request();
    const lead = next.side.pokemon[0];
    scene.protocol("|switch|p1a: " + lead.ident.split(": ")[1] + "|" + lead.details + "|" + lead.condition);
    scene.request(next);
    assert.deepEqual(scene.slots, [2, 1]);
    assert.deepEqual([...mapRequestPartyIndexes(ownerParty, next.side.pokemon, [0, 1]).values()], [2, 1, 0]);
    assert.equal(scene.stage, "choosing");
});

test("a fainted first slot leaves the surviving second slot playable in the scene", async () => {
    const party = ownerParty.slice(0, 2);
    const { sim, request } = await simulate(party);
    sim.makeChoices("move 1, move 1", "move 1, move 1");
    const scene = new TestScene(party);
    scene.request(request());
    assert.equal(scene.stage, "choosing");
    scene.selectMove(0);
    assert.deepEqual(scene.sent, ["pass, move 1"]);
});

test("the scene asks for a Fly target only on takeoff", async () => {
    const party = [member("Lugia", "fly"), member("Mew")];
    const { sim, request } = await simulate(party);
    const scene = new TestScene(party);
    scene.request(request());
    scene.selectMove(0);
    assert.deepEqual(scene.targets, [1, 2, -2]);
    scene.selectMove(1);
    scene.selectMove(0);
    assert.equal(scene.sent[0], "move 1 2, move 1");
    sim.makeChoices(scene.sent[0], "move 1, move 1");
    scene.request(request());
    scene.selectMove(0);
    scene.selectMove(0);
    assert.equal(scene.sent[1], "move 1, move 1");
});

function peer(role: "guest" | "owner") {
    const scene = new TestScene();
    const battle = new BattleSession(10);
    let request = EMPTY_REQUEST;
    let hud = INITIAL_HUD;
    let mode = "setup";
    const room = {
        status: "connected", role, ownerId: "owner", opponent: { connected: true, id: "guest" },
        connection: { send: async () => {} },
    } as unknown as ActiveOnlineRoomSession;
    const handlers: RoomMessageHandlers = {
        battle, getRoom: () => room, updateRoom: () => room,
        submitOpponentChoice: (choice, rqid) => scene.submitRemoteOpponentChoice(choice, rqid),
        sendRoomState: async () => {}, onOpponentLeft: async () => {}, onError: assert.fail,
        setBattleRuleset() {}, setOnlineBattleSetup() {},
        setOnlineBattleRequest: next => { request = typeof next === "function" ? next(request) : next; },
        setOnlineBattleState: next => { hud = typeof next === "function" ? next(hud) : next; },
        setMode: next => { mode = String(next); },
        onBattleEnd: () => { battle.end(); mode = "setup"; request = EMPTY_REQUEST; },
    };
    return {
        scene, battle, room,
        get request() { return request; }, get mode() { return mode; }, get hud() { return hud; },
        receive: (type: string, payload: unknown) => dispatchRoomMessage({
            type, payload, senderId: role === "guest" ? "owner" : "guest",
        }, handlers),
    };
}

test("only newer requests and HUD snapshots for the current battle are applied", async () => {
    const guest = peer("guest");
    const { request } = await simulate(ownerParty);
    const deliver = (battleId: number, rqid: number) => guest.receive("opponent-request",
        { battleId, rqid, request: { ...request(), rqid } });
    await deliver(1, 1);
    assert.equal(guest.request.rqid, 0);
    await guest.receive("battle-start", { battleId: 1, setup });
    await deliver(1, 5);
    const current = guest.request;
    assert.equal(current.rqid, 5);
    await deliver(1, 4);
    await deliver(1, 5);
    await guest.receive("battle-start", { battleId: 1, setup });
    assert.equal(guest.request, current);
    for (const sequence of [3, 1]) {
        await guest.receive("battle-state", { battleId: 1, sequence, state: { currentTurn: sequence } });
    }
    assert.equal(guest.hud.currentTurn, 3);
    await guest.receive("battle-finished", { battleId: 1 });
    assert.equal(guest.mode, "setup");
    await guest.receive("battle-start", { battleId: 2, setup });
    await deliver(2, 1);
    await deliver(1, 9);
    await guest.receive("battle-finished", { battleId: 1 });
    assert.equal(guest.request.rqid, 1);
    assert.equal(guest.mode, "onlineBattle");
    assert.equal(isBattleRequest({ rqid: 2, active: [{}] }), false);
    assert.equal(isBattleRequest({ ...current, forceSwitch: "invalid" }), false);
});

test("lost acknowledgements retry the same choice without playing it twice", async () => {
    const owner = peer("owner");
    const guest = peer("guest");
    let lost = false;
    owner.room.connection.send = async (event, data) => {
        if (!lost && event === "battle-ack") { lost = true; return; }
        await guest.receive(event, data);
    };
    guest.room.connection.send = owner.receive;
    assert.ok(owner.battle.begin(1));
    await owner.battle.deliver(owner.room.connection, "battle-start", { setup });
    const { request } = await simulate(ownerParty);
    const remote = { ...request(), rqid: 1 };
    owner.scene.remote(remote);
    await owner.battle.deliver(owner.room.connection, "opponent-request", { request: remote }, 1);
    await guest.battle.deliver(guest.room.connection, "opponent-choice", { choice: "move 1, move 1" }, 1);
    assert.equal(lost, true);
    assert.deepEqual(owner.scene.received, ["move 1, move 1"]);
    await guest.battle.deliver(guest.room.connection, "battle-finished");
    assert.equal(owner.battle.id, 0);
});

test("a missing reply times out and closing the match stops any pending retries", async () => {
    const session = new BattleSession(5);
    session.begin(1);
    session.acceptRequest(1);
    let attempts = 0;
    const transport = { send: async () => { attempts++; } };
    await assert.rejects(session.deliver(transport, "opponent-choice", {}, 1), /confirmou/);
    assert.equal(attempts, 3);
    const pending = session.deliver(transport, "opponent-choice", {}, 1);
    session.end();
    await pending;
    assert.equal(attempts, 4);
});

test("the actual simulator passes team preview, move and wait requests through validation", { timeout: 5000 }, async () => {
    const simulator = new PokemonShowdownSimulator();
    const received: string[] = [];
    let rqid = 0;
    try {
        await new Promise<void>((resolve, reject) => {
            void simulator.start(ruleset, ownerParty, guestParty, {
                onRequest(request) {
                    if (request.teamPreview) void simulator.choose("team 123").catch(reject);
                    else if (request.forceSwitch?.some(Boolean)) void simulator.choose("switch 3, pass").catch(reject);
                    else if (request.active?.length && received.length < 2) void simulator.choose("move 1, move 1").catch(reject);
                },
                onOpponentRequest(request) {
                    if (!isBattleRequest({ ...request, rqid: ++rqid })) {
                        reject(new Error("Unexpected request: " + JSON.stringify(request)));
                        return;
                    }
                    if (request.teamPreview) {
                        received.push("preview");
                        void simulator.chooseOpponent("team 12").catch(reject);
                    } else if (request.wait) {
                        received.push("wait");
                        resolve();
                    } else if (request.active?.length) {
                        received.push("move");
                        void simulator.chooseOpponent("move 1, move 1").catch(reject);
                    }
                },
                onProtocol() {},
                onError: reject,
            }, { player: "Owner", enemy: "Guest" }, { opponentControl: "remote" }).catch(reject);
        });
        assert.deepEqual(received, ["preview", "move", "wait"]);
    } finally { simulator.stop(); }
});

test("manual switching cannot hide a legal action when no reserve is eligible", async () => {
    const party = ownerParty.slice(0, 2);
    const { request } = await simulate(party);
    const scene = new TestScene(party);
    scene.request(request());
    scene.requestPlayerSwitch();
    assert.equal(scene.stage, "choosing");
});

test("a double switch reserves each member only once and cancellation preserves the first command", async () => {
    const party = [...ownerParty, member("Ditto")];
    const { request } = await simulate(party);
    const scene = new TestScene(party);
    scene.request(request());
    scene.requestPlayerSwitch();
    scene.switchPlayerPokemon(2);
    scene.requestPlayerSwitch();
    scene.cancelPlayerSwitch();
    scene.requestPlayerSwitch();
    scene.switchPlayerPokemon(2);
    assert.equal(scene.stage, "switching");
    assert.equal(scene.sent.length, 0);
    scene.switchPlayerPokemon(3);
    assert.deepEqual(scene.sent, ["switch 3, switch 4"]);
});

test("a dropped initial result is retried and an older HUD cannot undo victory", async () => {
    const owner = peer("owner"), guest = peer("guest");
    let dropped = false;
    owner.room.connection.send = async (type, data) => {
        if (type === "battle-result" && !dropped) { dropped = true; return; }
        await guest.receive(type, data);
    };
    guest.room.connection.send = owner.receive;
    owner.battle.begin(1);
    await owner.battle.deliver(owner.room.connection, "battle-start", { setup });
    await owner.battle.deliver(owner.room.connection, "battle-result",
        { state: { phase: "finished", winnerSide: "player" } }, 9);
    await guest.receive("battle-state", { battleId: 1, sequence: 8, state: { phase: "choosing" } });
    await guest.receive("opponent-request", { battleId: 1, rqid: 3, request: { rqid: 3, wait: true } });
    assert.deepEqual(guest.request, EMPTY_REQUEST);
    assert.ok(dropped);
    assert.equal(guest.hud.phase, "finished");
    await owner.battle.deliver(owner.room.connection, "battle-finished");
    assert.equal(guest.mode, "setup");
});

test("the guest uses the same arena markup as the owner, with local sides swapped once", () => {
    const { BattleArenaStage } = jiti("../components/game/game-canvas/BattleArenaStage") as typeof import("../components/game/game-canvas/BattleArenaStage");
    const { OnlineBattleView } = jiti("../components/game/online/battle/OnlineBattleView") as typeof import("../components/game/online/battle/OnlineBattleView");
    const summary = (party: BattleCombatant[]) => party.map(({ name }, index) => ({
        name, index, spriteUrl: "/sprites/back/" + name + ".png", currentHp: 100, maxHp: 100,
        status: "none" as const, fainted: false, isActive: index < 2,
    }));
    const playerParty = summary(ownerParty);
    const enemyParty = summary(guestParty);
    const room = { onLeave() {}, error: "" };
    const owner = renderToStaticMarkup(createElement(BattleArenaStage, {
        canvasRef: { current: null }, room, loading: true, onBack() {},
        hud: { ...INITIAL_HUD, playerParty: enemyParty, enemyParty: playerParty, playerActiveIndexes: [1, 0], enemyActiveIndexes: [0, 1] },
    }));
    const guest = renderToStaticMarkup(createElement(OnlineBattleView, {
        battleState: { ...INITIAL_HUD, playerParty, enemyParty, playerActiveIndexes: [0, 1], enemyActiveIndexes: [1, 0] },
        request: EMPTY_REQUEST, ownerParty, guestParty, ruleset, room,
        playerName: "Guest", opponentName: "Owner", onReturnToRoom() {}, onSubmitChoice: async () => {},
    }));
    assert.match(guest, /aria-label="Dusclops"/);
    assert.match(guest, /aria-label="Pikachu"/);
    assert.equal(guest, owner);
});

test("the guest sees local HP, attack timers and victory without inheriting the host cursor", () => {
    const { guestField } = jiti("../components/game/online/battle/adapters/onlineBattleMirror") as typeof import("../components/game/online/battle/adapters/onlineBattleMirror");
    const owner = { ...INITIAL_HUD, selectedMoveIndex: 3, playerHp: 0, enemyHp: 67,
        winnerSide: "enemy" as const, phase: "finished" as const };
    const guest = guestField({ ...owner, attackTimer: { player: [0, 1], enemy: [2, 0] } });
    assert.equal(guest.playerHp, 67);
    assert.equal(guest.enemyHp, 0);
    assert.equal(guest.winnerSide, "player");
    assert.equal(guest.selectedMoveIndex, 0);
    assert.deepEqual(guest.attackTimer, { player: [2, 0], enemy: [0, 1] });
    assert.equal(owner.selectedMoveIndex, 3);
});

test("the shared canvas only accepts a local restart on an unlocked field", () => {
    const { dispatchCanvasPointer } = jiti("../game/battle/rendering/battleCanvasInput") as typeof import("../game/battle/rendering/battleCanvasInput");
    const { getBattleCanvasControlLayout } = jiti("../game/battle/BattleRenderer") as typeof import("../game/battle/BattleRenderer");
    const rect = getBattleCanvasControlLayout(800, 480, 0, "finished").restartRect;
    assert.ok(rect);
    const unexpected = () => assert.fail("Unexpected input on a finished field");
    let restarts = 0;
    for (const locked of [true, false]) {
        dispatchCanvasPointer({
            canvasWidth: 800, canvasHeight: 480, x: rect.x + 1, y: rect.y + 1,
            renderState: { phase: "finished", moves: [], targetOptions: [], switchOptions: [], canCancelSwitch: false },
            controls: { locked, onRestart: () => { restarts++; }, onSelectMove: unexpected,
                onSelectTarget: unexpected, onRequestSwitch: unexpected, onSelectSwitch: unexpected,
                onCancelSwitch: unexpected },
        });
        assert.equal(restarts, locked ? 0 : 1);
    }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createInitialChoices, hasCompleteChoices, formatChoicesPayload, getUsedSwitchIndexes } from "../components/game/online/battle/requests/onlineChoiceSubmission.ts";
import { getTargets, isRequestMemberAvailable } from "../components/game/online/battle/requests/showdownRequestTargets.ts";
import type { SimulatorRequest } from "../game/battle/simulator/pokemonShowdownSimulator.ts";
import type { PartySlotSummary } from "../game/battle/BattleStats.ts";

const member = (name: string, active: boolean, condition = "100/100") =>
    ({ ident: "p2: " + name, details: name, active, condition });
const active = { moves: [], canTerastallize: "" };
function request(overrides: Partial<SimulatorRequest> = {}): SimulatorRequest {
    return { phase: "", prompt: "", availableActions: [], active: [], forceSwitch: [],
        teamPreview: false, rqid: 1, side: { pokemon: [] }, ...overrides };
}
const party = [member("Pikachu", true, "0 fnt"), member("Raichu", true), member("Eevee", false)];
test("singles and doubles require one choice per active slot", () => {
    assert.deepEqual(createInitialChoices(request({ active: [active] })), [""]);
    assert.deepEqual(createInitialChoices(request({ active: [active, active] })), ["", ""]);
});
test("wait and preview do not create move choices", () => {
    assert.deepEqual(createInitialChoices({ ...request({ active: [active] }), wait: true } as SimulatorRequest), []);
    assert.deepEqual(createInitialChoices(request({ teamPreview: true })), []);
});
test("only the forced slot needs a replacement", () => {
    assert.deepEqual(createInitialChoices(request({ forceSwitch: [true, false], side: { pokemon: party } })), ["", "pass"]);
});
test("two forced slots with one reserve require only one switch", () => {
    assert.deepEqual(createInitialChoices(request({ forceSwitch: [true, true], side: { pokemon: party } })), ["", "pass"]);
});
test("two healthy reserves allow two switches", () => {
    assert.deepEqual(createInitialChoices(request({ forceSwitch: [true, true], side: { pokemon: [...party, member("Ditto", false)] } })), ["", ""]);
});
test("fainted reserves cannot replace active Pokemon", () => {
    assert.deepEqual(createInitialChoices(request({ forceSwitch: [true, false], side: { pokemon: [member("Eevee", false, "0 fnt")] } })), ["pass", "pass"]);
});
test("choice payload preserves pass and signed targets", () => {
    assert.equal(hasCompleteChoices(["move 1 -2", ""]), false);
    assert.equal(hasCompleteChoices([]), false);
    assert.equal(hasCompleteChoices(["move 1 -2", "pass"]), true);
    assert.equal(formatChoicesPayload(["move 1 -2", "pass"]), "move 1 -2, pass");
    assert.deepEqual(getUsedSwitchIndexes(["switch 3", "move 1", "switch 5"]), [2, 4]);
});
const allies = [member("Pikachu", true), member("Raichu", true)];
const foes = [{ index: 3, name: "Gengar", isActive: true, fainted: false }, { index: 5, name: "Onix", isActive: true, fainted: true }] as PartySlotSummary[];
const targets = (kind: string, own = allies) => getTargets(kind, 0, own, new Map([[0, 2], [1, 4]]), foes, [3, 5]);
test("normal moves can target a living foe or partner, not self", () => {
    assert.deepEqual(targets("normal").map(t => [t.choice, t.partyIndex]), [[1, 3], [-2, 4]]);
});
test("ally moves exclude fainted partners and preserve slot numbers", () => {
    assert.deepEqual(targets("adjacentAlly").map(t => t.choice), [-2]);
    assert.deepEqual(targets("adjacentAlly", [allies[0], member("Raichu", true, "0 fnt")]), []);
    assert.deepEqual(targets("adjacentAllyOrSelf").map(t => t.choice), [-1, -2]);
});
test("spread moves do not request individual targets", () => {
    assert.deepEqual(targets("allAdjacent"), []);
});
test("request HP availability", () => {
    assert.equal(isRequestMemberAvailable("1/100 par"), true);
    assert.equal(isRequestMemberAvailable("0 fnt"), false);
});

test("a fainted active slot passes without inventing a forced switch", () => {
    assert.deepEqual(createInitialChoices(request({
        active: [active, active],
        side: { pokemon: party },
    })), ["pass", ""]);
});
test("a forced second slot preserves the first slot as pass", () => {
    assert.deepEqual(createInitialChoices(request({
        forceSwitch: [false, true],
        side: { pokemon: party },
    })), ["pass", ""]);
});

import { getRequestKind, availableSwitches } from "../game/battle/turn/requestChoices.ts";

test("request lifecycle prioritizes wait, preview and forced switches", () => {
    assert.equal(getRequestKind(request({ wait: true, active: [active], forceSwitch: [true] })), "wait");
    assert.equal(getRequestKind(request({ teamPreview: true })), "teamPreview");
    assert.equal(getRequestKind(request({ active: [active], forceSwitch: [true] })), "switch");
    assert.equal(getRequestKind(request({ active: [active] })), "move");
    assert.equal(getRequestKind(request()), "wait");
});

test("a double switch blocks only the selected reserve after party reordering", () => {
    const partyByRequest = new Map([[0, 2], [1, 1], [2, 3], [3, 0]]);
    assert.deepEqual(getUsedSwitchIndexes(["switch 3", ""], partyByRequest), [3]);
    assert.deepEqual(getUsedSwitchIndexes(["switch 3", "switch 4"], partyByRequest), [3, 0]);
});


test("locked move continuation prevents switching only for its own slot", () => {
    const locked = { ...active, moves: [{ move: "Razor Wind", id: "razorwind" }] } as SimulatorRequest["active"][number];
    const req = request({ active: [locked, active], side: { pokemon: [...allies, member("Eevee", false)] } });
    assert.equal(availableSwitches(req, ["", ""], index => index).size, 0);
    assert.deepEqual([...availableSwitches(req, ["move 1", ""], index => index)], [[2, 3]]);
});

// The simulator reorders its party after switches. Its nickname travels with
// the original team member even when two members have the same species.
export function simulatorNickname(name: string, partyIndex: number): string {
    return `${partyIndex + 1}-${name}`;
}

function readNickname(ident: string): string {
    return ident.slice(ident.indexOf(":") + 1).trim();
}

export function getNickname(ident: string): string {
    return readNickname(ident).replace(/^[1-6]-/, "");
}

export function originalPartyIndex(ident: string, partySize: number): number | undefined {
    const match = /^([1-6])-/.exec(readNickname(ident));
    if (!match) return undefined;
    const index = Number(match[1]) - 1;
    return index < partySize ? index : undefined;
}

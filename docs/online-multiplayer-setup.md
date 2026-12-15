# Online multiplayer setup

Online rooms use Supabase Realtime Broadcast and Presence. No database tables or
service-role key are required.

1. Create a Supabase project and ensure Realtime is enabled.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project's Connect panel.
   The legacy anon key is also accepted as
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Restart the Next.js development server.

The room owner creates an eight-character code, chooses singles or doubles, and
shares the code or invite link. Both players choose and confirm their own teams.
The owner's browser runs Showdown. The guest receives the current field and
submits choices through the room channel. Either player can return both players
to the lobby. Both must confirm their teams again for a rematch.

Use the same application revision in both browsers. After updating from a
version without battle acknowledgements, reload both clients and create a new
room. The two protocols are incompatible.

Rooms are temporary and depend on the owner staying connected. Public Realtime
channels let anyone with the code join or send messages. Use this setup for
casual play with friends. Never put a Supabase service-role or secret key in
a `NEXT_PUBLIC_` variable.

## Battle architecture

- `game/battle/turn/` defines legal targets, automatic passes, switch eligibility
  and party identity. Original team indexes are stable. Showdown switch
  positions change during play, and field positions are signed for targeting.
- `game/scenes/battle/requests/` consumes Showdown requests. A request decides
  which slots need input. Animation completion can release a deferred request.
  An HP change alone cannot open a switch menu.
- `components/game/game-canvas/BattleArenaStage.tsx` owns the toolbar, field
  and player slots for both browsers. Change this component for layout updates.
- `game/battle/rendering/battleFrame.ts` draws the arena, intro and result.
  Both browsers use the same HUD, switch options and pointer handling in
  `battleCanvasInput.ts`. Online rematches start from the lobby.
- `guestField` in `components/game/online/battle/adapters/onlineBattleMirror.ts`
  orients the incoming field once. All drawing uses the local player in the
  foreground. The guest controls its own cursor, targets and pending choices.
  The owner validates the request ID before forwarding a choice to Showdown.
- `game/online/protocol/` handles messages and retries. Each room owns a
  `BattleSession`. A new `battleId` isolates each rematch. Within a battle,
  `rqid` identifies a request and `sequence` orders field snapshots.

A room waits for the initial Presence sync before checking who joined.
The owner waits for the guest to acknowledge the start before launching the
simulator. Requests carry a field snapshot so an earlier dropped update does
not leave the guest with outdated positions. An acknowledgement confirms
receipt. Showdown can still reject a choice and issue a fresh request.

Start, choice and close messages have three delivery attempts. Requests and
results keep retrying at a slower rate until acknowledged, superseded or
cancelled when the battle ends. Receipt of the result closes turn input.
Returning to the lobby stops retries and resets readiness.

## Verification

Run `npm test` for the turn rules, Showdown integration, simulated message
delivery, arena markup, player perspective and Pokémon loading. Run `npm run lint` and `npm run build` before
releasing. The in-memory transport tests do not exercise Supabase or the canvas.

Use two isolated browser profiles for the following checks.

- Create a room, join, confirm teams, play singles and doubles, then rematch.
- With the same teams on both sides, compare the arena, move buttons, target
  selection and switch menu at the same viewport size. Repeat with different
  teams to verify each player sees their own team in front.
- Choose a target for Fly on its first turn. Continue without selecting again.
- Switch between duplicate species and verify the correct HP and commands.
- Faint both active members with one reserve. Make one switch, then continue
  with the survivor. Verify the empty slot requires no input.
- Check animation perspective, status, terrain, victory and return to the lobby
  from either browser. Disconnect one player during a turn.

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
The owner's browser runs the authoritative Showdown battle; the guest receives
the battle state and submits their choices through the room channel. After the
result, both players return to the same room. Either player can end it by
leaving.

Rooms are temporary and depend on the owner staying connected. They use public
Realtime channels, so the room code is the invitation: anyone who obtains it
can join or send messages. This is intended for casual play with friends, not
for private or competitive matches. Never put a Supabase service-role or secret
key in a `NEXT_PUBLIC_` variable.


## Refactor verification checklist

Before merging the online refactor, run the project build and TypeScript checks. Use two browsers running the same revision and verify:

- Room creation, join, readiness, leave and rematch.
- Singles and doubles: move selection, targeting, voluntary and forced switches, fainted slots.
- Duplicate and stale request IDs, invalid choices and recovery.
- HP, status, terrain, turn counter, animation perspective and victory.
- Local battle regression and disconnect behavior.

The host remains authoritative; public Supabase channels are not an authenticated battle server. These checks are pending, not completed.

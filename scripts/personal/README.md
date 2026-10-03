# Personal Biwenger bid probe

This standalone Node script inspects the current `/api/v2/market` response and prepares the
`POST /api/v2/offers` payload observed in Biwenger's browser request. It is not wired into the
BiwengerStats app or a scheduler. It does not expose a count of competing bids because the
provided `/market` response contains no such field.

Run it with no arguments in a terminal for the interactive flow:

```bash
node scripts/personal/biwenger-bid-probe.mjs
```

It fetches the market and the EuroLeague catalogue, lists players by name and price, asks for a
selection and an integer bid amount, then displays a summary. It sends `POST /offers` only if you
type `SI` at the final prompt. It refreshes the market and checks the listing again before sending.
Your own listings and players with an outgoing waiting offer cannot be bid on through this flow.
For another manager's player the offer's `to` field is that manager's ID; for a free player it is
`null`.

Use the attached JSON export without network access:

```bash
node scripts/personal/biwenger-bid-probe.mjs --fixture '/path/to/market-response.json' --player 39771 --amount 1360000
```

For a current, read-only request, provide your own account credentials through environment
variables or a Git-ignored `.env.local` in this worktree. The script loads `.env.local` automatically
for live requests; environment variables already set in the shell take precedence. Do not commit a
token or paste it into a command line. The script reads `BIWENGER_TOKEN`, `BIWENGER_LEAGUE_ID`,
and `BIWENGER_USER_ID`; it discovers the API version through `/account`, with optional
`BIWENGER_API_VERSION_FALLBACK` as in the app client.

```bash
node scripts/personal/biwenger-bid-probe.mjs --player 39771 --amount 1360000
```

The argument-based command prints the listing, deadline, your waiting offers and the proposed payload. It does not
send a bid. To submit once against a fresh `/market` read, add `--submit`. The script checks that
the player is listed, your account has no waiting offer for them, the listing has more than two
minutes left, and the amount falls between the listing price and your account's `maximumBid`.
It does not retry POST requests. If a POST times out, check Biwenger before running it again.

```bash
node scripts/personal/biwenger-bid-probe.mjs --player 39771 --amount 1360000 --submit
```

# Personal Biwenger bid probe

This standalone Node script inspects the current `/api/v2/market` response and prepares the
`POST /api/v2/offers` payload observed in Biwenger's browser request. It is not wired into the
BiwengerStats app or a scheduler. It does not expose a count of competing bids because the
provided `/market` response contains no such field.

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

This prints the listing, deadline, your waiting offers and the proposed payload. It does not
send a bid. To submit once against a fresh `/market` read, add `--submit`. The script checks that
the player is listed, your account has no waiting offer for them, the listing has more than two
minutes left, and the amount falls between the listing price and your account's `maximumBid`.
It does not retry POST requests. If a POST times out, check Biwenger before running it again.

```bash
node scripts/personal/biwenger-bid-probe.mjs --player 39771 --amount 1360000 --submit
```

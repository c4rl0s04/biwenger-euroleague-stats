# Personal Biwenger bids

Run the interactive planner in a terminal:

```bash
node scripts/personal/biwenger-bid-probe.mjs
```

It groups the live market by seller. Enter a number to select a player or `/text` to filter by player or seller. The detail view shows your balance, maximum bid, listing price, deadline, current bid count, and any outgoing bid already waiting. Enter two integer euro amounts: one for zero bids and one for at least one bid. The default execution time is five minutes before closing. Type `SI` to save the rule; this does not immediately bid.

Install the one minute macOS scheduler once:

```bash
node scripts/personal/install-bid-scheduler.mjs
```

The LaunchAgent runs `--run-due` once a minute while your Mac is awake and your user session is running. At the chosen time, the script refreshes `/market`, asks `/market/bids` for the count, refreshes `/market` again, and posts the selected amount only if the exact same listing is present and you have no waiting outgoing offer. Your existing bid always prevails. The script stops at two minutes before closing. Sleep, shutdown, expired credentials, or network failure can mean no bid is sent.

Rules are stored privately in `~/Library/Application Support/biwenger-bid-probe/rules.json`. Before POST, a rule is marked `attempted`, so a timeout or crash cannot trigger an automatic duplicate. Inspect Biwenger if a rule shows `uncertain`. List or remove rules with:

```bash
node scripts/personal/biwenger-bid-probe.mjs --list-rules
node scripts/personal/biwenger-bid-probe.mjs --remove-rule 39771
```

The script loads credentials from environment variables or a Git ignored `.env.local` in this worktree: `BIWENGER_TOKEN`, `BIWENGER_LEAGUE_ID`, and `BIWENGER_USER_ID`. It reads the API version from `/account`. Never commit or paste the token into a command. `/market/bids` returns a count, not the other managers' amounts. This league's Premium configuration makes viewing the count free; verify that before using the script in another league.

The earlier direct inspection and submission interface is still available:

```bash
node scripts/personal/biwenger-bid-probe.mjs --player 39771 --amount 1360000
node scripts/personal/biwenger-bid-probe.mjs --player 39771 --amount 1360000 --submit
```

`--submit` sends immediately. The argument based command without it only previews. A fixture can be inspected without network access using `--fixture /path/to/market-response.json`.

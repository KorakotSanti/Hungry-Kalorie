# Hungry Kalorie

Your personal calorie and macro tracker. It's a phone web app, plus an MCP server so Claude can save foods and recipes into it.

```
            ┌──────────── your phone ────────────┐
            │  Hungry Kalorie app  Claude app    │
            └─────┬───────────────────┬──────────┘
        /api/* routes           /api/mcp (MCP tools)
                  └──────┬────────────┘
                   lib/core.ts   ← every action lives here once
                         │
          Postgres (Docker container)   USDA FoodData Central
```

**How a scan works:** your library → USDA → if it's in neither, the barcode goes to "Needs label". You send Claude a photo of the label, Claude saves it to your library, and the next scan finds it instantly. Each barcode only ever has one entry.

---

## Setup on your mini PC (about 20 minutes)

You need Docker with the Compose plugin on the mini PC (`docker compose version` should work), a domain with your reverse proxy, and HTTPS on it.

```
phone / Claude ──HTTPS──▶ your reverse proxy (kalorie.yourdomain.com) ──▶ mini PC :3000 ──▶ app ──▶ Postgres (container)
```

### 1. Copy the project to the mini PC
Unzip it anywhere, for example `~/hungry-kalorie`. (Using a private GitHub repo + `git pull` makes updates easier later.)

### 2. Create your `.env`
```bash
cd ~/hungry-kalorie
cp .env.example .env
nano .env
```
Fill in:
- `POSTGRES_PASSWORD`: random, run `openssl rand -hex 32`
- `APP_PASSWORD`: what you'll type to open the app
- `MCP_SECRET`: random, run `openssl rand -hex 32` again (use a different value)
- `USDA_API_KEY`: free key from https://fdc.nal.usda.gov/api-key-signup
- `APP_BIND`: keep `127.0.0.1` if the reverse proxy runs **on the mini PC**. Use `0.0.0.0` if it runs on **another machine**.

### 3. Start it
```bash
docker compose up -d --build
docker compose logs -f app     # should end with "Ready"; Ctrl+C to stop watching
```
Check it locally: `curl -I http://localhost:3000` should answer `307` (a redirect to the login page).
Tables are created automatically on first use. Both containers restart on their own after a reboot.

### 4. Point your reverse proxy at it
Create a subdomain, e.g. `kalorie.yourdomain.com`, proxying to `http://<mini-pc-ip>:3000` (or `http://localhost:3000` on the same box).

- **Caddy:**
  ```
  kalorie.yourdomain.com {
      reverse_proxy localhost:3000
  }
  ```
- **Nginx Proxy Manager:** add a Proxy Host, scheme `http`, forward to the mini PC IP, port `3000`, request an SSL certificate, and turn on **Force SSL**.
- **Nginx:** a normal `proxy_pass http://127.0.0.1:3000;` block with TLS. Leave buffering on its defaults.

Requirements for Claude's connector:
- The URL must be **public HTTPS on the standard port 443**. Claude can't connect to URLs with a custom port like `:8443`.
- Claude connects from Anthropic's servers, not from your phone, so the subdomain **can't be LAN-only, VPN-only (e.g. Tailscale), or behind a login page** such as Authelia, Authentik or Cloudflare Access. If you use one of those, add a bypass rule for the path `/api/mcp`. The MCP secret protects that path.
- The phone camera also only works over HTTPS.

### 5. Put it on your phone
Open `https://kalorie.yourdomain.com` in Safari (iPhone) or Chrome (Android), log in, and **Add to Home Screen**. Set your targets in **Settings**.

### 6. Connect Claude
1. On claude.ai (web or desktop): **Settings → Connectors → Add custom connector**.
2. Name: `Hungry Kalorie`. URL: `https://kalorie.yourdomain.com/api/mcp`
3. Under **Sign-in method** choose **API key**, paste your `MCP_SECRET`, and set **Send as** to **Authorization: Bearer** (it adds the word Bearer for you).
4. Save. It works in the Claude phone app too. Make sure the connector is on in your chat.

Things to try in Claude:
- *(photo of a nutrition label)* "Save this to Hungry Kalorie."
- "Find me a high-protein chicken dinner under 600 calories and save it to Hungry Kalorie."
- "Here's a TikTok recipe: [paste the caption or link]. Work out the macros per serving and save it."
- "Log 2 eggs and a slice of toast for breakfast."
- "How much protein do I have left today?"

### In the app
- **Add food:** the **+** in the middle of the bottom bar. Search or scan a barcode; it logs to the day you're viewing.
- **Full nutrition:** on Today, tap *Full nutrition* for every nutrient on the day you're viewing.
- **Build a recipe:** Recipes → *+ New*. Weigh ingredients in as you cook, weigh the finished dish, then set the number of servings or the grams per serving. No cooked weight? The app uses the uncooked weight of the ingredients instead, and says so. You can log it by servings or by grams.
- **See a food before you log it:** picking a food opens a full-screen summary: where its energy comes from, what it adds to your goals, highlighted nutrients, and the full list. Tap a heading to open or close it.
- **Net carbs:** your carb goal counts net carbs (total carbs minus fiber). Foods still store total carbs, as printed on the label.
- **Eating out:** + → *Eating out*. Search for the dish, add its main parts, or type in calories from a menu, then pick small, regular or large. It's saved as an estimate and labeled that way. Or describe the meal to Claude.
- **Days you couldn't track:** tap *Mark as not tracked* on that day. Averages and the plan skip it, and skip blank days too.
- **Plan:** Today → *Calorie plan and weigh-ins*. Enter your details, goal weight and a deficit (or a date) to get a daily calorie goal and an estimated finish. Your targets only change when you tap *Use these targets*. After about a month of logs and weigh-ins, it offers a maintenance number based on your own results.
- **Typos are fine** in USDA searches ("brocolli" finds broccoli).

### Day-to-day commands
| Task | Command (run in the project folder) |
|---|---|
| See logs | `docker compose logs -f app` |
| Restart | `docker compose restart app` |
| Apply code changes | `docker compose up -d --build` |
| Stop everything | `docker compose down` (your data is kept) |
| Back up now | `./scripts/backup.sh` → `backups/hungrykalorie-DATE.sql.gz` |
| Daily backups | `crontab -e`, then add `15 3 * * * cd /home/YOU/hungry-kalorie && ./scripts/backup.sh >> backups/backup.log 2>&1` |
| Restore a backup | `gunzip -c backups/FILE.sql.gz \| docker compose exec -T db psql -U hungrykalorie hungrykalorie` (into an empty database) |

⚠️ `docker compose down -v` **deletes your database**. Never add `-v` unless you mean it.

<details><summary>Prefer cloud hosting instead? (Vercel + Neon)</summary>

Import the repo on Vercel, add a Neon Postgres database from Vercel → Storage (this sets `DATABASE_URL`), add `APP_PASSWORD`, `MCP_SECRET`, `USDA_API_KEY` and `APP_TIMEZONE` as environment variables, and deploy. The app works the same way.
</details>

---

## Running it on your computer (optional, for tinkering)
```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL + DATABASE_SSL=false (see bottom of the file)
npm run dev                     # open http://localhost:3000
```
The camera needs HTTPS on a phone, so test scanning on the deployed version. Typing barcode digits works locally.

To change something on the mini PC: edit the code, then `docker compose up -d --build`.

---

## Where things live (a learning map)

| File | What it does |
|---|---|
| `lib/core.ts` | **Start here.** Every action: save food, look up barcode, log, recipes, daily totals. |
| `tests/` | `npm test` checks the maths. `npm run test:db` checks saving and loading, using a separate test database. |
| `lib/mcp-tools.ts` | **The AI part.** Defines the tools Claude can use. Read the descriptions: they're the "prompt" Claude sees, and changing them changes Claude's behavior. |
| `app/api/mcp/route.ts` | The MCP endpoint + secret check. |
| `lib/plan.ts` | The plan maths: maintenance calories, the projection, and learning from your results. |
| `lib/usda.ts` | Talks to USDA and converts its data into "per serving" numbers like the label. |
| `lib/db.ts` | Database connection + table definitions. |
| `Dockerfile`, `docker-compose.yml` | How the app and database run on your mini PC. |
| `app/api/*` | Small routes the phone screens call. Each one just calls `lib/core.ts`. |
| `app/page.tsx`, `app/add/…`, `app/foods/…` | The screens. |
| `middleware.ts` | Password protection for the app. |

**Ideas for your next steps:**
1. **Tune a tool description.** If Claude misreads labels or picks the wrong barcode, improve the text in `lib/mcp-tools.ts`. That's prompt engineering for tools.
2. **Add a tool.** For example `get_week_summary`, so you can ask "How did I do this week?" Add a function in `core.ts`, then register it in `mcp-tools.ts`.
3. **In-app label scanning (paid upgrade).** Add a route that sends the label photo to the Claude API with the same `save_food` schema. Your app then reads labels itself, without switching to Claude. Cost is a fraction of a cent per new product.

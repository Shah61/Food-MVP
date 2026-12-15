# Order by Chat — conversational ordering MVP

Guests scan a table QR code and order by talking to an AI waiter in **English, Bahasa Melayu or 中文**, or a Malaysian mix of all three. There is no language picker: the guest simply writes, and the AI replies in the same language while the screen follows. Replies come with real food photos, prices and one-tap buttons. The order goes to a kitchen display, and the kitchen's status changes flow back to the guest's phone.

Sample restaurant: McDonald's Malaysia (menu names, photos and RM prices for illustration only; replace with the client's own brand and photos before showing it as theirs).

This repository is the **guest app** (plus the kitchen screen and the client demo). Menu, prices, stock and orders come from the shared backend in the **food-ordering-admin** repository, which also holds the owner's admin website. Nothing about the menu is hard-coded any more: what the owner changes in the admin shows up here, and the AI waiter knows about it, within a second or two.

## Run it

1. Start the backend first (see food-ordering-admin/README.md). It listens on port 8787.
2. Then:

```bash
cp .env.example .env.local   # VITE_AI_PROVIDER=openrouter for the real AI, empty for the offline one
npm install
npm run dev                  # http://localhost:5188 (forwards /api to localhost:8787)
```

| Route | What it is |
| --- | --- |
| `/` | Product home page: animated hero, how it works, languages, kitchen, walkthroughs, table QR cards |
| `/tables` | Table 12 and 18 QR cards, editable demo address, SVG downloads, and print layout |
| `/demo` | **Live demo** for clients: the guest's phone and a simplified kitchen side by side. `/demo?play=<id>` starts an example automatically (`budget`, `manglish`, `kids`, `zh`, `mix`, `changes`) |
| `/table/12` | Guest ordering screen (any table number works). Phone-first; on laptops it fills the window with the live order beside the chat |
| `/kitchen` | Kitchen display for real service (opens without a PIN): sound alerts, crew calls, history, "all day" totals. Works on a tablet or second monitor |

Phones, the kitchen tablet and the admin all sync through the backend, so they can be different devices. To try it with a real phone, open the app on your computer's network address (Vite prints it) on the same Wi-Fi, or use the deployed site.

Other scripts: `npm run build`, `npm run typecheck`, `npm run test:agent` (prints how the offline AI handles ~30 sample messages).

## The AI waiter

- `VITE_AI_PROVIDER=openrouter`: the real model, through the backend's `/api/agent`. The key and the model choice live on the backend (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`). For Gemini, set `OPENROUTER_MODEL=google/gemini-2.5-flash` (or newer) there. Nothing changes here.
- Empty: an offline, rule-based stand-in that speaks the same "tool call" protocol. It needs no key or internet, which is handy as a fallback during a pitch.

For each message the backend builds the prompt from the **live** menu (only items on sale, with prices and portions left). It then checks every action the model takes against the database before the guest's order changes. The model therefore can't invent items or prices, add sold-out items, or add more than is in stock. In real-AI mode the flow is: AI builds the order → guest confirms → mock payment (DuitNow QR / card / e-wallet, nothing charged) → kitchen. In offline mode it's "Send to kitchen", pay at the counter.

**Local testing only (`npm run dev`):** `?test=all` on a table page (e.g. `http://localhost:5188/table/1?test=all`) runs the real-AI guest conversations through the real screen and shows pass/fail and cost. Cases live in `src/features/test/`. It refuses to start unless the backend reports a local test database (see `food-ordering-admin/TESTING.md`). `VITE_SHOW_AI_USAGE=true` shows tokens and cost under each AI reply. The test runner, `?debug` and the cost meter are left out of production builds completely, so none of them work on the live site.

## Architecture

```
src/
  ai/                   Protocol between AI and UI (types.ts), tool definitions, system prompt,
                        reply templates (copy.ts, EN/BM/中文), OpenRouter client, offline mock agent
  store/                chat.ts (runs the agent and applies its tool calls), cart, orders, staff sign-in
  services/             remoteOrderService: orders through the backend, live updates by server-sent events
  data/                 menu.ts (live menu container), catalogSync.ts (loads + follows the backend),
                        seedMenu.ts (the sample menu the backend loads into an empty database)
  lib/                  pricing.ts (shared with the backend), stock.ts, deals.ts, api.ts, liveEvents.ts
  features/             customer/ (guest app), kitchen/, home/, demo/, tables/, test/
  i18n/strings.ts       UI strings in English, Bahasa Melayu and 中文
```

`src/lib/pricing.ts`, `src/data/types.ts`, `src/data/menu.ts`, `src/data/seedMenu.ts` and `src/services/orderTypes.ts` are copied into the backend and admin (`npm run sync-shared` in food-ordering-admin/backend) so every part computes prices the same way. The server's total is the one that counts.

## Deploying

Firebase Hosting (`firebase.json`) or Vercel (`vercel.json`). Both are static hosting. Set `VITE_API_URL` to the backend's address at build time. The full, step-by-step guide for the whole system is in **food-ordering-admin/DEPLOYMENT.md**.

## Presenting

The demo page tells one story: a guest talks to the AI, confirms, and the kitchen receives it. It is laid out for 1280×800 up to 1920×1080; the phone scales up on larger screens so it stays readable from across a room.

1. Open `/demo` full-screen, or click any walkthrough on the home page.
2. **Play an example** plays a real conversation on the phone. It types, taps and sends through the real interface, and you can take over at any point:
   - **Hungry, under RM20** (English): a budget question becomes a photo shortlist, tap to add, "make it large and change the drink", kitchen → Ready.
   - **Manglish, in one breath**: *"Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo."* plus "second burger large", "Tambah satu lagi Coke", "Remove the fries".
   - **Family with kids**: Happy Meals with toys, drinks and dessert in plain words.
   - **中文点餐** and **English, BM and 中文 in one chat**: detected automatically; the guest's screen follows their language.
   - **Change of mind**: a sold-out alternative, an add-on after sending (the ticket shows **Updated by guest**), then a cancel refused once cooking has started, which becomes a crew call.
3. What the audience sees: on confirm, the order summary folds into "Sent to the kitchen · A107", a chip with the order number travels along the line, and the ticket lands in **New**. Each kitchen tap sends the new status back to the phone. A crew call arrives as a red banner on the kitchen, and "Crew on the way" travels back when someone answers it.
4. The demo kitchen is deliberately simple: order and table, items and quantities, the customisations that matter in bold, the status and one next action. Everything else lives on the full `/kitchen` display.
5. **Start over** clears the phone and the demo kitchen. **Table 12 / 18** switches the guest's table. The **⋯** menu opens the standalone guest and kitchen screens, the table QR codes, and the error states (**Make the next AI reply fail**, **Make the next order fail to send**).

## Accessibility notes

- Base text is 17px, with a one-tap **Large text** mode (20px). Every size is in rem, so everything scales.
- Touch targets are at least 44px, with strong gold focus outlines for keyboard users.
- Every step can be done by tapping. Typing is optional. The AI's suggested replies sit under its latest message, and a tapped answer becomes the guest's own message.
- Reduced-motion users get no fly-to-tray or pulse animations, and the home page hero shows a still frame.
- Layouts are checked from 320px phones to 1920px displays, in both text sizes. The header, order bar and kitchen tickets use container queries, so they adapt to Large text as well as screen width.

## Mobile and performance

- An inline loading screen paints before any JavaScript arrives. Libraries ship as separate cached files, and the home page quietly fetches the demo and kitchen screens once idle.
- The most-ordered food photos preload while the guest reads the welcome screen (skipped on data-saver). A photo that has loaded once never fades in again.
- On iPhone the app follows the visible area, so the keyboard never pushes the header off screen, and the latest message stays in view when the keyboard opens. The header and notifications respect the notch.
- Chat entrances and the typing dots run as CSS animations, which stay smooth while a reply is being drawn. Every button shrinks slightly when pressed.
- Double-tap zoom is off, so quick taps on + stay taps (pinch-zoom still works). Long-pressing a photo or button doesn't pop up menus.
- Notifications can be flicked away. The kitchen board redraws only when orders change; each timer ticks on its own.
- Home-screen icons and a web app manifest are included, and the browser bar turns dark on the kitchen display.

## Off-topic guard

The waiter only talks about food and the guest's order. Anything else (code, homework, jokes, politics, questions about the AI, keys, payments or other guests) gets one short line and menu chips.

- The prompt's SCOPE section says what is in and out. The model flags off-topic messages with the `redirect_to_menu` tool.
- The backend (`food-ordering-admin/backend`) keeps that reply to two short sentences (else a fixed line) and drops everything except product cards. A reply containing code or pieces of the prompt is replaced, whatever the model flagged.
- The rule-based parser gives a free second opinion: if it finds food or the order in the message, a redirect is refused and the model must answer.
- After 3 off-topic replies in a row, the next message goes to the model only if the parser finds food in it; otherwise the fixed line and chips come back at no cost.
- On your own computer (`npm run dev`), `/table/12?debug=1` shows the token and cost line under each reply (remembered for the tab; `?debug=0` hides it). Not available on the live site.

## Known limits (MVP)

- Payment is a mock (nothing is charged). A real gateway (e.g. DuitNow/FPX through a Malaysian provider) is the next step for a paying client.
- The sample menu's photos are linked from mcdonalds.com.my, which can refuse some requests; cards then fall back to the category icon. Upload the client's own photos in the admin (they're stored in the database).
- On the free backend plan the first visit after 15 quiet minutes takes about a minute (a "waking up" screen shows). Open the site a couple of minutes before a pitch, or set up the keep-alive ping in DEPLOYMENT.md.
- The offline AI understands the menu, quantities, sizes, meals, swaps, removals, budgets and recommendations. Truly open-ended requests need the real AI.

### Pitching with the table cards

Open `/tables` for two distinct examples: Table 12 and Table 18. Each QR includes its table route. Use **Save card** for a vector SVG or **Print both cards** for a two-card sheet. For a real phone, replace localhost in the address field with the running server’s Wi-Fi address or your published origin, then update the codes before saving. The live demo can switch between the same two tables. 

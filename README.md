# Order by Chat — conversational ordering MVP

A frontend proof of concept: guests scan a table QR code and order by talking to an AI waiter in English, Bahasa Melayu, 中文 or தமிழ் (or a mix). The assistant replies with real food photos, prices and one-tap buttons, keeps a live order, and sends it to a kitchen display. The kitchen's status changes flow back to the guest's phone.

Sample restaurant: McDonald's Malaysia (menu names, photos and RM prices for illustration only).

> Frontend only. The AI is a local, rule-based stand-in that speaks the same "tool call" protocol Gemini will use. There's no backend, payment or real AI connection yet.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL (port **5188**).

| Route | What it is |
| --- | --- |
| `/` | Product home page: animated hero, how it works, languages, kitchen, walkthroughs, table QR code |
| `/demo` | **Live demo**: guest phone and kitchen display side by side (a Guest/Kitchen switch on phones), with scripted scenarios. `/demo?play=<id>` starts one automatically (`budget`, `manglish`, `kids`, `zh`, `ta`, `changes`) |
| `/table/12` | Guest ordering screen (any table number works, e.g. `/table/7`). Add `?demo=1` for a floating "Demo scripts" button |
| `/kitchen` | Kitchen display (works on a tablet or a second monitor) |

The guest and kitchen screens sync in real time across tabs and windows in the same browser (localStorage + BroadcastChannel). To scan the QR from a real phone, open the home page using your computer's network address (Vite prints it), with both devices on the same Wi-Fi. Cross-device sync needs a real backend; see below.

Other scripts: `npm run build`, `npm run typecheck`, and `npm run test:agent` (runs ~30 utterances through the mock agent and prints the tool calls and resulting cart).

## Presenting

1. Open `/demo` full-screen, or click any walkthrough on the home page.
2. Pick a scenario in the top bar. It types, speaks, taps and sends through the real interface:
   - **Hungry, under RM20** (EN): budget search, tap-to-add card, "make it large and change the drink", kitchen → Ready.
   - **Manglish, in one breath** (BM): *"Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo."* plus "second burger large", "Tambah satu lagi Coke", "Remove the fries".
   - **Family with kids**: Happy Meals with toys, drinks grid, desserts in one sentence.
   - **中文点餐** / **தமிழில் ஆர்டர்**: auto-detected; the whole interface switches language.
   - **Change of mind**: sold-out alternative, add an item after sending (kitchen sees **MODIFIED**), cancel refused once cooking starts → call staff.
3. Or take over at any time: type on the phone, tap tickets on the kitchen board.
4. **Fail next AI reply** / **Fail next send** show the error and retry states. **New guest** resets the phone; the kitchen's ↻ button re-seeds the sample tickets.

## Architecture

```
src/
  ai/
    types.ts            ToolCall + UIBlock protocol (the contract between AI and UI)
    tools.ts            Gemini function declarations for the same tools
    systemPrompt.ts     Prompt builder: persona, language rules, live menu, cart, orders
    gemini/geminiAgent  Gemini adapter (inactive until configured)
    mock/               Rule-based multilingual agent used for the MVP
    copy.ts             Reply templates in 4 languages
  store/
    chat.ts             Orchestrator: runs the agent, executes tool calls, renders blocks
    cart.ts orders.ts settings.ts ui.ts toasts.ts
  services/
    orderTypes.ts       OrderService interface
    localOrderService   localStorage + BroadcastChannel implementation
  features/
    customer/           Guest app: conversation, product cards, sheets, order tray
    kitchen/            Kitchen display
    home/               Product home page and its animated hero
    demo/               Split-screen presenter, scripted scenarios
  data/menu.ts          Menu, meal rules, modifiers, upcharges, aliases (EN/BM/中文/தமிழ்)
  i18n/strings.ts       UI strings in 4 languages
```

**How a message flows:** `chat.send()` → `agent.respond(text, context)` → `{ text, lang, toolCalls[] }` → the orchestrator applies `add_to_order`, `update_order_item`, `remove_from_order`, `submit`/`cancel` and so on to the cart or order service, and renders `show_products`, `show_choices` and `show_order_review` as interactive blocks. The UI never depends on which agent produced the calls.

## Switching to Gemini

1. Deploy a small server endpoint that forwards the request body to `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` with your API key. Keep the key server-side.
2. Create `.env.local`:
   ```
   VITE_AI_PROVIDER=gemini
   VITE_AGENT_ENDPOINT=https://your-server.example.com/agent
   VITE_GEMINI_MODEL=gemini-2.5-flash
   ```
3. Restart. `GeminiAgent` sends the system prompt (menu + live cart + orders), recent history and `TOOL_DECLARATIONS`, then maps Gemini's `functionCall` parts onto the same `ToolCall` union. No component changes are needed.

Recommended next steps: stream replies; send voice audio straight to Gemini instead of browser speech recognition; validate tool arguments server-side against the menu; and replace `LocalOrderService` with a real backend (REST + WebSocket, Firestore or Supabase) by implementing `OrderService`.

## Accessibility notes

- Base text is 17px, with a one-tap **Large text** mode (20px). Every size is in rem, so everything scales.
- Touch targets are at least 44px, with strong gold focus outlines for keyboard users.
- Voice input in all four languages (where the browser supports it), and optional read-aloud replies.
- Every step can be done by tapping. Typing is optional.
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

## Known limits (MVP)

- The mock agent understands the menu, quantities, sizes, meal/ala carte, drink and side swaps, common removals and extras, ordinals ("second burger"), budgets and recommendations. Truly open-ended requests need the real LLM.
- Photos load from mcdonalds.com.my. Offline, cards fall back to emoji.
- Sync is per browser (tabs, windows, iframes), not across devices.
- Speech recognition depends on the browser (best in Chrome and Edge).

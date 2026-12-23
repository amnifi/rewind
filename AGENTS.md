<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UI conventions

The design system is documented in `design/design-system.md`; read it before UI work and update it in the same change when tokens, components or navigation change. Tokens live in `src/app/globals.css`, primitives in `src/components/ui` (shadcn `base-nova` on Base UI — use the `render` prop, not `asChild`), product pieces in `src/components/app` and `src/components/brand`.

- **Surfaces.** Every base surface (page, rail, panel, cards, editor, dialogs, menus, inputs) is pure white in light and pure black in dark; editor code blocks are an exception (`--code-base`, see the doc), and so are inset grouped lists and a page's opening card on `bg-muted`. Otherwise muted, secondary and hue-soft fills are for states and small controls only. No gradients; blur only on the floating phone bars (`bar-glass`).
- **Type.** Geist for words (code included), Geist Mono for numbers only via the `num` utility (`time` and `kbd` get it automatically); no other font, except the logo wordmark in `logo.tsx`, set in Bricolage Grotesque (`font-brand`).
- **Colour.** Violet `primary` for controls; section hues (`reminders`, `assistant`) only on icons, badges and empty states via the `hue-*` utilities. Never hard-code colours in components; add light and `.dark` values for new tokens.
- **Shell.** Desktop: one Mac-style sidebar (`app-sidebar.tsx`) on every section: header with +, the sections, what the section adds (`panelSectionOf`; Home/Revise categories, Assistant chats; shared state in `panel-store.ts`), then Admin, Settings and the account. ⌘B hides it and `AppRail` takes its place. Phones: `AppHeader` (account menu holds Settings and Admin) and the floating tab bar (Home · Assistant · Cycle when available, with a round + beside it); the + opens the New revision sheet (`CreateSheet`). Reminders are called revisions in the interface (section "Revise"); code, routes and tools keep "reminder". Nav items live once in `nav-config.ts`. Settings is one hub under `/app/settings`. Interface pages live at `/app/*` (Home is the reminders list at `/app`) and share the shell in `src/app/app/layout.tsx`; the old `/app/v1/*` URLs redirect there.
- **Mobile first.** Works at 360px with no horizontal scroll; touch targets ≥ 40px on phones; inputs keep `text-base` on mobile.
- **Motion.** Quick and purposeful (see the doc); never while typing, never delaying an action; respect reduced motion.
- **Cache Components.** Request-bound work goes behind `<Suspense>` with a skeleton matching the final layout. Don't call `new Date()` or `Math.random()` in server-rendered shells.
- **Personal data in the browser.** Keys are listed in `src/lib/device-data.ts`; anything personal must be cleared by `forgetSignedInData()`.


## AI assistant and MCP parity

The in-app assistant and the MCP server should be able to do whatever the user can do in the app. Whenever you add, change or remove a feature (a server action, a page, a flow, a field), update both in the same change. Removing a feature means removing or adjusting its tools too. If a feature should not get a tool (settings, admin, auth, billing, permanent deletes), leave it out on purpose and say so in your summary.

- **Logic lives in `src/lib`.** Put the actual change in a shared server function (like `reminders.ts`, `categories.ts`) that both the server action and the assistant tool call, so access rules stay the same. Don't copy logic into the tool.
- **Tools.** Reminder tools live in `src/lib/assistant-reminder-tools.ts`, category and backup tools in `assistant-category-tools.ts` and `assistant-backup-tools.ts`, web search and the plan checklist in `assistant-web-tools.ts`, and they are wired up in `src/app/api/ai/chat/route.ts`. Scope every tool to the user (and the active space); return `{ error }` instead of throwing for expected failures; return `id`, `title` and an app `url` when the tool touches an item.
- **Bulk actions.** When adding or changing a tool, make it take many items in one call whenever that makes sense (trash, restore, pin, move, complete, delete, create, read): `ids` (or an `items` array) capped with `batchIds` / `BATCH_MAX`, run through `eachItem` from `src/lib/assistant-batch.ts` so it returns `{ items, failed }` and one bad id doesn't stop the rest. A confirmed bulk tool takes `titles` in the same order as `ids` and asks once for the whole batch. Skip it only where each item needs its own input or its own OK, and say so in your summary.
- **Registration.** For a new write tool, add it to `WORKSPACE_WRITE_TOOLS` in `src/lib/assistant-tool-names.ts` so the lists refresh. Destructive tools go in `CONFIRMED_TOOLS` (or get a `toolApproval` rule in the chat route) so the user confirms first.
- **Picker and UI.** Add the tool to a `#` pick in `src/lib/assistant-picks.ts` (and its icon in `composer-pickers.tsx` for a new pick), and give it a label and icon in `src/components/assistant/tool-row.tsx` (plus confirmation text in `confirmCopy` if it asks first).
- **Instructions.** Describe when and how to use it in `src/lib/assistant-prompt.ts`, and remove lines about anything that no longer exists.
- **MCP.** The MCP server (`src/app/api/mcp/route.ts`) serves the same tools through `src/lib/workspace-tools.ts`, which reuses `reminderTools` and the other tool sets, so a tool added there reaches MCP too. Check it's listed in `toolsFor` (add a new tool set there), that `WORKSPACE_WRITE_TOOLS` and `CONFIRMED_TOOLS` mark it right, and update the MCP instructions in `src/lib/mcp-prompt.ts` the same way as `assistant-prompt.ts`. A tool that only makes sense inside the app (`ask_user`, `update_plan`) stays out of MCP on purpose; say so in your summary.

## Browser automation

Do not use the Playwright MCP (or any browser automation) unless the user explicitly asks for it in the current request. Verify UI work with `pnpm lint`, `pnpm build`, and by reading the code; ask the user before opening a browser.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

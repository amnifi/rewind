# Rewind design system

The rules, tokens and components behind the app's look and feel. Tokens live in
[`src/app/globals.css`](../src/app/globals.css); shared components live in
`src/components/ui`, `src/components/app` and `src/components/brand`. When this
doc and the code disagree, the code wins — update this doc in the same change.

## Direction

**Native, premium and playful.** It should feel like an iPhone or Mac app,
not a website: large titles, inset grouped lists, a floating glass tab bar and
round controls, with small moments of delight. Phones come first. Writing and
reading stay calm and distraction-free.

Colour follows 60/30/10: the white (black in dark) base is the 60, ink, grey
and the soft grouped fill (`muted`) are the 30, and violet is the 10, kept for
controls and selection. Section hues and the lime spark stay small.

| Decision | Choice |
| --- | --- |
| Personality | Refined + playful |
| Colour | One brand colour (electric violet) for controls; section colours only on icons and badges |
| Density | Balanced (rows about 40–56px) |
| Shapes | Rounded + playful: pill buttons, 20px cards, 24px dialogs |
| Motion | Expressive but quick (≤ 320ms), never while typing |
| Icons | Lucide outline; the active or featured icon gets a soft duotone fill |
| Illustration | Custom SVG spots in empty, error, success and onboarding states only |
| Lists | Adaptive: list ↔ cards, remembered per section |

## Non-negotiables

### Base surfaces

- **Light: pure white `#FFFFFF`. Dark: pure black `#000000`.**
- This applies to every base surface: page, rail, panel, cards, dialogs,
  menus, popovers, drawers, inputs and tables.
- Use `bg-background`, `bg-card`, `bg-popover` or `bg-sidebar`. All four resolve
  to pure white or pure black.
- Two exceptions, both from the native look:
  - **Grouped fill.** Lists of rows and a page's opening card (Home's today
    ring) sit in an inset grouped container on `bg-muted`, `rounded-3xl`, with
    `divide-foreground/7` hairlines between rows, like iOS Settings. Rows
    inside have no fill of their own.
  - **Glass bars.** Bars that float over content (the phone top bar and tab
    bar) use the `bar-glass` utility: the base colour at 80% with a blur. Use
    it nowhere else.
- Otherwise never use a tint, grey, gradient, blur glass or image as a container
  background.
- Build hierarchy from type, spacing, hairline borders (`border`,
  `ring-1 ring-border`) and restrained elevation.

### State fills

`bg-muted`, `bg-secondary`, `bg-accent`, `bg-hue-soft` and `bg-primary/10` are
only for:

- grouped list containers and a page's opening card (see Base surfaces)
- hover, pressed and selected states
- active tab pills
- chips and badges
- icon tiles, toggles and progress tracks
- skeletons

### Typography

- **Geist** for all words (`font-sans`, headings, code too) and **Geist Mono**
  for numbers: times, dates, counts, day numbers and badges.
- Use the `num` utility (Geist Mono plus `tabular-nums`) on figures; `time`,
  `kbd` and `[role="timer"]` get Geist Mono automatically.
- Don't add another font, and don't set words in Geist Mono.

### Colour that carries meaning

Keep it visible; avoid all-grey restyles:

- inline code is red
- callouts get a coloured left accent on a hairline card
- tables get violet value badges and a hairline, and a lime spark
- section icons are tinted

## Colour tokens

### Core palette

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` / `card` / `popover` / `sidebar` | `#FFFFFF` | `#000000` | All base surfaces |
| `foreground` | `#15121F` | `#F3F1FA` | Body text |
| `muted-foreground` | `#66627A` | `#A29EB6` | Secondary text |
| `primary` | `#6D4AFF` | `#9B85FF` | Buttons, focus, selection, links |
| `primary-foreground` | `#FFFFFF` | `#0E0826` | Text on primary |
| `secondary` / `accent` | `#F1EDFF` | `#1B1533` | Violet state fill |
| `secondary-foreground` | `#3F26C9` | `#D4CAFF` | Text on the violet state fill |
| `muted` | `#F4F3F8` | `#15131D` | Neutral state fill (hover, chips, skeletons) |
| `border` | `#ECEAF3` | `#25222F` | Hairlines |
| `input` | `#DCD9E7` | `#34303F` | Field borders |
| `ring` | `#6D4AFF` | `#9B85FF` | Focus ring |
| `scrollbar` | `#000000` | `#FFFFFF` | Scrollbar thumbs: a square, 14px, edge-to-edge thumb at 20% (30% when the area is hovered, 45% while dragged). Set globally in `globals.css`; don't add `scrollbar-thin` or `scrollbar-color`, which switch it off in Chrome |
| `coral` | `#FF6B5B` | `#FF8A7D` | Supporting accent |
| `highlight` | `#FFF0BB` | `#4D3900` | Highlighted text in the editor |
| `lime` | `#B5E61D` | `#C6F03A` | Sparks, highlights, success moments (`lime-foreground` for text on it) |
| `diagram-connector` | `#8F889F` | `#9D95B2` | Mermaid connectors and arrowheads |
| `diagram-outline` | `#BCAEF2` | `#6A53A8` | Mermaid node and decision outlines |
| `diagram-yes` / `-soft` | `#157347` / `#EDF8F1` | `#75D5A0` / `#10251B` | Mermaid yes chips, and the node a yes leads to |
| `diagram-no` / `-soft` | `#986013` / `#FFF5E7` | `#EDBD76` / `#2B2010` | Mermaid no chips |
| `diagram-soft` | `#F1EDFF` | `#21173B` | Mermaid decision fill, edge labels, tile, active tab |
| `table-accent` | `#6542DC` | `#B9A5FF` | Tables: value badges, controls |
| `table-accent-soft` | `#F1EDFF` | `#21173B` | Tables: badge, tile, active cell and selection fill |
| `table-hairline` | `#D7CDF9` | `#4A376D` | Tables: the frame's top edge and the header rule |
| `table-hover` | `#FAF8FF` | `#100B19` | Tables: row hover |
| `table-spark` | `#A0C51C` | `#C5ED58` | Tables: the tile's tiny sparkle |

### Section hues

These appear only on section icons, badges, empty states and section-specific
accents. Controls stay brand violet.

| Section | Light | Dark |
| --- | --- | --- |
| `reminders` | `#EF4B5C` (coral red) | `#FF7A86` |
| `cycle` | `#C7366F` (berry rose) | `#F27AA8` |
| `assistant` | `#A63EE8` (magenta violet) | `#D07BFF` |

### Hue utilities

Set the hue on a parent, then use the derived utilities:

```tsx
<div className="hue-reminders">
  <span className="bg-hue-soft text-hue ring-1 ring-hue ring-inset">
    <BellIcon className="fill-hue-soft" />
  </span>
</div>
```

| Utility | Effect |
| --- | --- |
| `hue-reminders`, `hue-cycle`, `hue-assistant`, `hue-primary`, `hue-muted` | Set `--hue` |
| `text-hue` / `bg-hue` / `border-hue` | Use the hue as-is |
| `bg-hue-soft` | A 13% hue tint, for tiles and pills |
| `ring-hue` | A 28% hue ring |
| `fill-hue-soft` | Duotone fill for Lucide icons |

In TypeScript, `hueClass` and `NavHue` live in
`src/components/app/nav-config.ts`.

### Status colours

`success`, `warning`, `info`, `destructive` and `tip` are each tuned for both
themes. Tile, pill and dot classes per tone are in `src/components/brand/tone.ts`.

### Charts

`chart-1` … `chart-5`: violet, blue, green, amber, coral.

## Typography

Geist and Geist Mono have weights 100–900. Build hierarchy with size, weight
and spacing.

| Role | Classes |
| --- | --- |
| Page title (Home, Cycle, Settings, Admin) | Large title: `text-[2.125rem]/tight sm:text-[2.5rem]/tight font-extrabold tracking-tight` |
| Section heading | `text-xl font-extrabold tracking-tight` |
| Card title | `text-[0.9375rem]` or `text-base`, `font-bold` / `font-extrabold` |
| Eyebrow label | `text-xs font-extrabold tracking-wide uppercase` |
| Body | `text-sm` / `text-[0.9375rem]`; long text uses `1.0625rem/1.7` on phones and `base/1.7` from `md` up |
| Meta | `text-xs text-muted-foreground`, `font-semibold` when it sits beside a title |

Use `text-balance` for headings and `text-pretty` for body text; both are
applied globally (headings, paragraphs and `data-slot` titles and descriptions,
except inside the editor). Use `tabular-nums` for counts, dates, times and
sizes; `time`, `table`, `kbd` and `Badge` have it already. Truncate or
`line-clamp-*` long titles; never let them push layout.

## Shape

`--radius` is 12px.

| Class | Radius | Use |
| --- | --- | --- |
| `rounded-lg` | 12px | Menu items, small tiles |
| `rounded-xl` | 16px | Inputs, icon tiles, panel rows |
| `rounded-2xl` | 20px | Cards, list containers, popovers, menus |
| `rounded-3xl` | 24px | Dialogs, sheets, drawers, grouped lists |
| `rounded-full` | pill | Buttons, chips, tabs, segmented controls, search fields, avatars |

## Elevation

Hierarchy comes from borders first. Shadows only lift things that float or
respond.

| Token | Use |
| --- | --- |
| `shadow-card` | Hover or raised state of cards |
| `shadow-float` | Popovers, menus, dialogs |
| `shadow-glow` | Primary call to action (Create, Send) |
| `shadow-lift` | Rare hero emphasis |

Don't put shadows on static cards. Overlays use `bg-black/25` (light) and
`bg-black/70` (dark), with no blur.

## Spacing and layout

- Page container: `mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8`.
  Home uses `max-w-3xl`; Settings and Admin use `max-w-4xl`.
- Vertical rhythm: `gap-6` / `gap-8` between sections, `gap-3` inside a section.
- Touch targets: ≥ 40px on phones (`h-10 md:h-9` is the usual pattern); the reminder Home and panel use 44px.
- `pb-safe-nav` clears the phone tab bar and the home indicator; `pb-safe` covers
  the safe area alone.
- No horizontal page scroll at 360px; wide content scrolls inside its own frame.

## Motion

| Token | Value | Use |
| --- | --- | --- |
| `--motion-fast` | 120ms | Presses, hovers |
| `--motion-base` | 200ms | Menus, toggles, switches |
| `--motion-slow` | 320ms | Sheets, page content arriving |
| `ease-out` | `cubic-bezier(.22,1,.36,1)` | Things arriving |
| `ease-spring` | `cubic-bezier(.34,1.4,.64,1)` | Things that land with a little give |
| `ease-snap` | `cubic-bezier(.2,0,0,1)` | State changes the user caused |

### Animation utilities

| Utility | Use |
| --- | --- |
| `pressable` | Press scale for any tappable surface |
| `animate-rise` | Enters by rising and fading in |
| `animate-pop` | Badges and dots appearing |
| `animate-fade` | Fades in |
| `animate-wiggle` | Playful nudge |
| `animate-check` | Tick popping in |
| `animate-burst` | Completion ring |
| `animate-draw` | SVG stroke drawing in |
| `animate-float` | Slow illustration float |
| `skeleton-sweep` | Skeleton sweep: a band that slides as a transform |

### Motion

Motion 14 (`motion/react`, formerly Framer Motion) is wrapped by `MotionProvider`
(`src/components/app/motion-provider.tsx`), which applies
`reducedMotion="user"` and the app spring. Use it for:

- shared-layout indicators (`layoutId`): the rail pill, the tab-bar pill and the
  settings tabs
- `AnimatePresence` exits, such as completed reminders folding away

Use plain CSS for everything simpler.

### Page changes

Section changes use a React `ViewTransition` (`page-transition.tsx`). The old
page fades out and the new one rises in.

### Rules

- Never delay an action for an animation. Run the action first, then animate
  (for example, reminder completion).
- Animate entries once. Don't re-animate on rerender or on each stream chunk.
- Animate only `transform` and `opacity` (colour and border on small controls).
  Never animate width, height, position, margin or padding: bars slide a
  full-width fill with `translateX`, panels that open and close fade, the side
  panel slides while the page takes its place at once.
- Looping animations pause while off-screen (`PauseOffscreenLoops`, mounted in
  the root layout). New loops need nothing extra.
- `prefers-reduced-motion` is honoured globally in CSS, and by `MotionConfig` for
  Motion.

## Icons and illustration

- **Icons:** Lucide only. 16px (`size-4`) in rows and buttons, 20px (`size-5`) in
  the rail, tab bar and tiles.
  - Stroke 2, or 2.25 when active.
  - Active and featured icons get `fill-hue-soft`.
- **Icon tiles:** `IconTile` (`brand/primitives.tsx`) gives a soft or solid tile
  in a tone.
  - Use `size-9`–`size-12` with `rounded-xl` / `rounded-2xl`.
- **Illustrations:** `<Illustration kind=… />` (`brand/illustrations.tsx`),
  drawn with the `.illo` classes in `globals.css`.
  - Paper cards on a hue wash, a lime `spark`, and a slow float.
  - They are decorative (`aria-hidden`); the copy beside them carries the
    meaning.
  - Kinds: reminders, search, trash, assistant, team, error, lost, done.
- **Logo:** Amnifi family mark (Orbit kit). `LogoMark` is a lowercase "r" in ivory with a
  blue dot `#4DA3FF` on an ink tile (`--mark`, `--mark-glyph`, `--mark-dot`; tile corner 25%,
  glyph 66% of the tile). `Logo` adds the lockup "amnifi rewind": "amnifi"
  regular in `muted-foreground`, "rewind" bold, both lowercase in Bricolage
  Grotesque (`font-brand`, the only place that face is used), tracking −3.5%.
  `app/icon.svg`, `favicon.ico`, the apple icons and `public/icons/*` show the
  same mark.
- **Third-party marks:** `GoogleMark` (`brand/google-mark.tsx`) keeps Google's
  own four colours, the one place literal colours are allowed. Show it at
  `size-4` inside an outline button or on a white `rounded-[0.625rem]` tile with a
  hairline ring (Settings > Account).

## Components

### Primitives (`src/components/ui`)

| Component | Notes |
| --- | --- |
| `Button` | Pill-shaped. Sizes: `xs` h-7, `sm` h-8, `default` h-9, `lg` h-11, `icon` 9, `icon-sm` 8, `icon-xs` 7, `icon-lg` 11. Variants: `default` (violet, glow on hover), `outline` (white plus border), `secondary` (violet tint), `ghost`, `destructive` (solid red), `link`. Use `size`, not ad-hoc height or radius overrides. |
| `Input` / `Textarea` / `Select` / `NativeSelect` / `InputGroup` / `Combobox` | White, `rounded-xl`, `border-input`, `h-10` |
| `Dialog` / `AlertDialog` | `rounded-3xl`, `p-6`, `shadow-float`, white footer with a top hairline |
| `Sheet` / `Drawer` | White or black; drawers are `rounded-t-3xl` with a swipe handle |
| `Popover` / `HoverCard` / `DropdownMenu` / `ContextMenu` / `Menubar` / `Select` popup | `rounded-2xl`, `p-1.5`, `shadow-float`; items are `rounded-lg`, `py-1.5`, with an accent highlight |
| `Tabs` | Pill list on `bg-muted`; the active tab is a white pill with a hairline |
| `Switch` | 40×24 with a spring thumb |
| `Card` | `rounded-2xl ring-1 ring-border`, no shadow |
| `Empty` | Centred; use with `Illustration` in `EmptyMedia` |
| `Skeleton` | `skeleton-sweep`; skeletons should match the final layout |
| `Kbd` | `rounded-md` chip |
| `Bubble` | `default` = violet (user messages); `muted` / `outline` / `tinted` are white with a border |

### App components (`src/components/app`, `src/components/brand`)

| Component | Use |
| --- | --- |
| `SectionHeader` (brand) | Section headings |
| `SettingsTitle`, `SettingsSection`, `SettingsCard`, `SettingsRow`, `SettingsRowIcon`, `SettingsLinkRow`, `SettingsActionRow`, `DangerZone` (`src/components/settings/settings-panels.tsx`) | Settings and Admin pages, like iOS Settings. `SettingsTitle` is the large title (`text-[2.125rem]` / `sm:text-[2.5rem]` extrabold, a muted line under it, optional eyebrow and actions). `SettingsSection` is one group: a small uppercase muted label (red with `danger`) and optional `action`, the grouped card(s), and its `description` as a muted footnote. `SettingsCard` (or `settingsListClass` on a `ul`) is the inset grouped list: `rounded-3xl bg-muted`, `divide-foreground/7`, no border. `SettingsRow` is a ~52px row: a 30px tinted `rounded-[0.625rem]` icon (`SettingsRowIcon`), the title and a muted line, and its control on the right, wrapping under the text only when too narrow; `below` holds wider controls (Appearance puts an iOS segmented control there: soft track, white sliding thumb). `SettingsLinkRow` is a navigation row with a chevron; `SettingsActionRow` makes the whole row the button, violet or, with `destructive`, red (Delete account, Leave/Delete organization, Sign out other devices, New key). Forms sit in a grouped card (`settingsFormClass`, `p-4 sm:p-5`) with white `rounded-xl` inputs; notices use `settingsNoticeClass` (an `Alert` on the grouped fill). `DangerZone` (kept for compatibility) is a grouped card with a red icon and red title. Admin stat card figures use `num`. |
| `IconTile`, `StatusPill` (brand) | Tiles and status pills by tone |
| `UserAvatar` `online`, `PresenceStatus` (`presence-status.tsx`) | Online status: a `success` dot on the avatar plus an "Online" pill (dot, `success`), else muted "Last seen 5 minutes ago". Relative times start after hydration. Teammates see it on Settings > Team unless the person turned off "Show when I'm online" (Settings > Account); admins always see it in Admin > Users. |
| `AdaptiveView`, `ViewSwitch`, `useViewMode` (`view-toggle.tsx`) | List ↔ cards per section (`localStorage` key `view:<section>`). Children style card mode with `group-data-[view=grid]/view:*`, so switching never remounts rows. |
| `ConfirmDialog` | Destructive confirms: red warning tile and solid red button |
| `CreateSheet` (`create-sheet.tsx`, `reminders/quick-add.tsx`) | The New revision sheet, opened by the phone tab bar's round + and the sidebar's or rail's +. Phones: an iOS sheet (`rounded-t-[2.125rem]`, the drawer grabber) with a violet Cancel and a centred "New revision" header. Desktop: the same content in a dialog (`sm:max-w-lg`, title `text-xl font-extrabold`). Top to bottom: **What and when**, a small muted label over a large field on the grouped fill (`rounded-[1.25rem] bg-muted`, `text-lg font-semibold`, an inset 2px violet ring on focus); typed dates, times and repeats are picked up and shown in the field as a violet chip (mono date, the repeat, × to drop it), with a muted hint under it. **Categories** (only when the user has some): toggle pills, idle `bg-muted` with the colour dot, picked `bg-foreground text-background` with a tick (`aria-pressed`); one scrolling row on phones, wrapping on desktop. **How to remember it**: two cards side by side (`rounded-[1.25rem]`, `min-h-26`, `aria-pressed`), *Spaced review* ("N reviews over X weeks", from the user's review days) and *Just once* (the default: "One reminder", or *As typed* plus the repeat when the text has one); the picked one is `bg-primary/10` with an inset 2px violet ring and a round violet tick. **Review days** (Spaced review only): a grouped card with a scrolling row of review-set pills (the default days first, named after their set or "Your days", then the user's and the app's sets, then Custom; picked is `bg-foreground text-background` with a tick, `aria-pressed`), a white mono field for Custom days ("1, 3, 7, 30"), the start chip (`bg-foreground text-background`, "Today" or "Fri 18"), each review day as a violet mono pill; the footnote names Settings › Revision for the default set (no link: leaving would lose the draft). The pick applies to this revision only, and the sheet goes back to Just once, no categories and the default days after each add; reviews start at the typed time, or now. Then a full-width violet **Add revision** pill (`h-12` on phones), disabled while empty. |
| Assistant (`src/components/assistant`) | The chat, as a floating window or phone drawer (`assistant-panel.tsx`) and as a page (`assistant-page.tsx`). **Header**: a `text-[1.0625rem] font-bold` title with the status line, and Recent chats and New chat as round `bg-secondary text-primary` buttons (`size-10` on phones, `size-8` on desktop); the floating window's own controls (bigger, open as page, close) stay plain round ghost buttons; hairline `border-foreground/6`. **Messages**: the user's are right-aligned violet bubbles (`bg-primary text-primary-foreground`, `rounded-[1.375rem] rounded-br-md`, `text-base` on phones), attached pictures on `bg-muted` tiles; replies are plain text on the base beside a small soft assistant tile (`size-7.5 rounded-[0.625rem] bg-hue-soft text-hue`). **Cards in replies** sit on the grouped fill with no border or shadow: tool rows are an inset grouped list (`rounded-3xl bg-muted divide-foreground/7`); the plan, charts and quiz summary are `rounded-3xl bg-muted p-4`. A question adds an inset `ring-2 ring-primary/30`, a delete confirmation `ring-2 ring-destructive/35`, an error `ring-1 ring-destructive/30`; question choices are white rows, picked `bg-primary/10` with a violet border. **Composer**: a floating field (`rounded-[1.625rem] bg-background shadow-float ring-1 ring-foreground/8`, a violet ring on focus) with a round violet send button (a dark round Stop while working) and the tool toggles (#, @, images, web search, model) on its lower row. On phones the page keeps it above the tab bar (`assistant-page.tsx`). "Answer above to continue" is a muted pill. **Empty state**: illustration, a large left-aligned title (`text-[2.125rem]/tight font-extrabold`, `sm:text-[2.5rem]`), a muted line, then "Try asking" chips (`rounded-full bg-muted`, icon in a white circle in the assistant hue). Not set up: a `rounded-3xl bg-muted` card with the AI settings pill. **Chat history**: the sidebar's "Recent chats" group and the in-chat history view list rows `h-8.5 rounded-xl px-2.5 text-sm` (`h-10` on phones) with a chat icon and the title; the current one is `bg-foreground/8 font-semibold`, hover `bg-foreground/6`; delete shows on hover (always on phones; swipe and right-click still work). The sidebar shows titles only; the history view adds the relative time under its own "Recent chats" heading. |
| `ReminderForm` | With no date set, offer Today, Tomorrow and Next week as outline pills. Today follows the same timing as typing “today” in the title. Hide calendar icons in narrow panels. |
| `SnoozeSheet` | What a reminder notification's tap opens (`/app/reminders?snooze=<row key>`): one-tap times (15 minutes, 1 hour, 3 hours, This evening, Tomorrow, Next week), a typed time ("fri 4pm") and Mark done. A drawer on phones, a dialog on desktop. The notification's own buttons stay Done and Snooze 1 hour. |
| `SidePanel` (`side-panel.tsx`) | A panel over the page: right-side `Sheet` on desktop, bottom `Drawer` on phones, with an eyebrow, a title, a 44px close and its own scroll. |
| `RemindersHome` (`src/components/reminders/reminders-home.tsx`) | Home (`/app`), Revise (`/app/reminders`) and the calendar (`/app/reminders/calendar`). A large-title header: "Today" on Home with every category (else the category's name, or "All revisions"), the long date under it (plus the open and overdue counts off Home), and round Calendar (or List) and Edit (when a category is picked) buttons, plus New revision from `md` up (phones use the tab bar's +). Home's list then opens on `TodayHero`: a grouped card with a ring of today's revisions done (done today out of done plus still due today, with a lime spark at the ring's tip), "n left for today" (or "All done for today", "Nothing due today"), "Next up at <time>: <title>" and an overdue pill. Then a sideways-scrolling row of filter chips: All, each category (its icon in its colour, open count), Uncategorized when it has any, and a dashed New category chip. A pick filters in place and keeps `?category=<id>` (and `?month=`), so Back and links work. Home then lists Due (overdue and today, a quiet line when nothing is) and Upcoming (everything later or undated), each with a one-line hint under its title; Reminders has All / Upcoming / Completed tabs grouped Overdue, Due today, Tomorrow, Next 7 days, Later, No date; the calendar shows `MonthCalendar`. All list `ReminderCard` rows in inset grouped containers: a 56px complete button drawn as a 26px ring in the first category's colour (primary without one, destructive when overdue; a filled primary check when done), the avatar when one is set, the title, a meta line (due in Geist Mono, red when overdue — "Overdue · 3 days ago" once two days late; a revision's reviews as dots plus "Review 2 of 6", a bar past ten; categories), and a 44px schedule button (repeat or calendar icon, its series label as the tooltip). Notes show in the panel, not the row. A category's icon is its own (`icon`, picked in New or Edit category, from the reminder icon set; until then Work and Personal get a fitting one, others a folder). Chips list empty categories and ones with reminders. A series shows as one card, its earliest open time. All open reminders reach the browser, so chips and lists agree, by the viewer's clock. |
| `MonthCalendar` (`month-calendar.tsx`) | A card with the month's name, Today (when away from it) and 44px previous / next buttons; a Monday-first grid of whole weeks, each day a button (48px tall on phones) with its number (today on a primary circle, the picked day on a primary/10 fill) and up to three dots: the reminder's or its category's colour, `hue` without one, `destructive` when overdue, muted when done, then "+n". Days of other months are faded and open their month. Under it the picked day's `ReminderCard`s, or a "Nothing planned" empty state. Months load from the server (`?month=`); the browser sorts times into its own days. |
| Revisions | In the interface every reminder is a "revision" and the section is "Revise"; code, routes, the database and assistant tools keep the reminder names. Spaced reviews are a revision with a `spaced` repeat: "Spaced review" in the repeat picker (or `?add=revision`) starts now with the user's review intervals from Settings › Revision (`reminder_settings`; default 1, 4, 14, 30 days). Settings › Revision is one Review schedule row: a hairline preview card ("New revisions use" plus the set's name or Custom, a Today pill and a violet Day n pill per review, "6 reviews over about 5 weeks", and Edit days), then the user's sets (`reviewSets`, starting as the app's `REVIEW_PRESETS`: Exam soon, Doubling, Standard, Steady, Long-term, Lifelong) as radio-style cards in two columns from `sm` (check circle, name, reviews and span, days; the one in use gets the selected primary ring and fill), each with a ⋯ menu (Edit, Make a copy, Delete with an Undo toast), and New set. Past six sets a search box (name, or days like "30") sits above them and the list scrolls inside a `ScrollArea` (about 3½ rows from `sm`, 4½ cards on phones); no match shows a Clear search link. Edit days, New set and Edit share one dialog: days as "1, 3, 7, 21" with a live preview, and a name (optional for Edit days, to keep them as a set; up to 20 sets, a new set with a taken name replaces it, a rename can't take one). A new set starts being used; editing the set in use keeps it in use. The Repeat field lists the sets under Review intervals; the panel's `RepeatChooser` shows them as pills under Revise. With "Follow the day you revise" on, checking a review off moves the later ones by how early or late it was done, as per-time moves. |
| `ReminderPanel` (`reminder-panel.tsx`) | A `SidePanel` with views: actions (See notes, Schedule, Edit, Delete, Mark complete), schedule (a reminder's real times, All / Upcoming / Completed, a tap opens that time), edit and new (`ReminderForm variant="panel"`, with `RepeatChooser` as a sub-view), delete (series pick this / following / all; undo follows), and New or Edit category (name, icon, colour, delete with a confirm; items stay). |
| `Cycle` (`src/components/cycles`) | Personal period tracker at `/app/cycle` (Home), `/app/cycle/calendar`, `/app/cycle/history` and `/app/cycle/insights`, with a large title "Cycle" (`h1`, Home's large-title classes), the person tile and `CycleNav` at the top, and no workspace switcher in the sidebar (it is health data independent of workspaces, with nothing stored in `localStorage`). `CycleNav` is an iOS segmented control: a `bg-muted` `rounded-full` track of four equal segments (Today · Calendar · History · Insights; "Today" is the Home route, labelled in `cycle-nav.tsx`), `h-10` on phones and `h-8` from `md` (where the track shrinks to fit), with a `bg-background` thumb (`dark:bg-foreground/14`) that slides between them (`motion.span layoutId`). Pages under it use `h2` and below. **Visibility and default owner**: Cycle only appears in navigation (sidebar, rail, the phone tab bar's Cycle tab and ⌘K) when `getCycleHome` reports `visible` (the account tracks its own cycle — female, non-binary or gender unset — or at least one cycle is shared with it). Visibility is computed on the server in `src/app/app/layout.tsx` behind `<Suspense>` and starts hidden so accounts without Cycle never see it flash in; visiting `/app/cycle*` when not visible redirects to `/app`. Accounts that do not track their own cycle open on the oldest shared owner by default (`?owner=<defaultOwnerId>`, preserving `?month=` on the calendar); no UI copy mentions or implies gender. **Home** opens on a `CycleIllustration` onboarding card (`rounded-3xl bg-muted`) when nothing is logged yet. Otherwise: a date line with a round `secondary` `icon-lg` Share button (`CycleShareSheet`) for the owner, then a grid of two columns from `lg` (one on phones). The **Today card** (`rounded-3xl bg-muted`, the page's opening card) holds `CycleRing`, the status headline (`h2`) and subline, and pill actions (`h-12` on phones, `h-11` from `md`): violet "Log period", or "End period" while a period is ongoing, plus a `secondary` "Log today" link to the log card; read-only viewers get none. Beside or below it: "This period" (an inset grouped row while a period is active: start day, day N and usual length or end day and length, "Edited by", and an "Edit" pill opening `PeriodSheet`), "Coming up" (an inset grouped list with icon tiles: next period with its range and "Likely start <earliest> – <latest>", fertile window and ovulation, each with the relative day in `num`; the confidence badge sits by the heading, and the confidence line, naming the number of cycles and "Cycles getting longer/shorter" when there is a trend, is the list's footnote) and "Today's log" (`DayLogEditor` with `onFill`), then the non-medical-advice note. `CycleRing` is a 240px (256px from `sm`) SVG: 22-unit proportional phase arcs on a quiet `foreground/6` track (period `--cycle`, follicular muted ink, fertile soft `--tip`, luteal soft `--primary`, an ovulation ring marker), today as a haloed knob (white disc, hairline, phase-coloured centre; dashed halo when late), and the centre reading "Cycle day", the day in `num` (4rem) and a phase pill. While a period is ongoing it reads "Period day N" with an "Ongoing" pill and draws the logged days solid over a soft "Expected" arc. It has a `role="img"` summary label and a phase key (Period, Expected while ongoing, Fertile, Ovulation, Luteal). **End period sheet** (`EndPeriodSheet`, `end-period-sheet.tsx`): while a period is ongoing and the viewer can edit, "End period" opens a `Dialog` (bottom drawer on phones, centred on desktop) asking "Started <day>. When did it end?" with two radio cards (native radios; checked is `bg-secondary` plus a 2px `ring-primary`): "Today" and "Another day" (disabled when it started today), which reveals an `IsoDatePicker` from the period's first day to today. A "Period length N days" line in `num`, then Cancel and violet "End period" pills. It calls `endPeriodAction`; the toast is `toast.undoable` ("Period ended today · N days"), and Undo reopens the period with `editPeriodAction(id, { endDate: null })`. `PeriodSheet` only logs and edits periods. **Day log chips** (`DayLogEditor`): borderless pill toggles (`min-h-10`, `aria-pressed`); idle chips are `bg-muted`, or `bg-background` when the editor sits on the grouped fill (`onFill`). Flow (`FLOW_LEVELS`, droplet plus 1–4 strength dots) turns solid `bg-hue` with `text-background` in `hue-cycle`; symptoms (all `SYMPTOMS`, a checkmark when selected) turn `bg-hue-soft text-hue`; mood (`MOODS`, checkmark) turns violet `bg-primary`. Read-only chips use the same selected styles. It saves optimistically and debounces notes, with no animation while typing. Owner check-in pushes open `/app/cycle/calendar?checkin=<day>-<slot>` with today’s sheet open and mood first in the log editor. Flow and the action to end an open period are on the same sheet. **Calendar** (`CycleCalendar`): a Monday-first grid paged by `?month=YYYY-MM` on the base surface (no card): an `h2` month title with the year in `num`, a `secondary` "Today" pill when away from the current month, round `bg-muted` 40px previous / next buttons, short weekday labels and `rounded-xl` cells with a `num` day number circle. Day marks pair colour with shape so state never relies on colour alone: logged period (solid `bg-hue` circle, flow-tinted cell, strength pips), predicted (dashed circle), could start (dotted circle on days in the likely start range outside the predicted period), fertile (`bg-tip/12` wash and dash), ovulation (`ring-tip` and dot), daily log (top-right `bg-primary` dot), today (`ring-primary` cell) and selected (`bg-primary/14`); a key follows (Period, Predicted, Could start, Fertile, Ovulation, Logged, Today). The `SidePanel` day sheet's eyebrow reads "Today", "Period day N" or "Cycle day", then phase pills ("Period could start" among them), then full-width pill actions: violet "End period here" (only for an ongoing period, on days from its first day to today, with a "Records a N-day period, <start> – <day>." caption and the same undoable toast as the End period sheet), `secondary` "Start period here" (past days and today outside any period) and a muted "Edit period" (days inside a period; an ongoing one covers its start to today), then `DayLogEditor`. **History** (`CycleHistory`): three `StatCard`s in one row even on phones (`rounded-3xl bg-muted`: label, `num` figure with a small muted unit, detail); the cycle-lengths chart card (`rounded-3xl bg-muted`, a stacked Recharts `BarChart`: period days in `--cycle`, rest of cycle in soft `--chart-1`, an average reference line and a "Period days / Rest of cycle" key); then "Past cycles" and "Logged periods" as inset grouped lists (`num` dates and lengths). Logged rows keep the droplet tile, notes and "Edited by", with round Edit (`PeriodSheet`) and Delete buttons (Delete uses `toast.undoable` calling `restorePeriodAction`), and a `secondary` "Log period" pill beside the heading. **Insights** (`CycleInsightsView`, figures from `buildCycleInsights` in `src/lib/cycle-insights.ts`, shared with the `get_cycle_insights` tool): a range segmented control (the same track and sliding thumb as `CycleNav`; 3 / 6 / 12 cycles / All via `?range=`, 6 by default, `?owner=` kept) with the "Since <date>" line, five `StatCard`s on the grouped fill (cycles tracked, average cycle, average period, regularity with ±days, predictions within 2 days; regularity's value is a word, so not mono), then a two-column grid (one column on phones) of `rounded-3xl bg-muted` chart cards with `h3` titles: cycle length `LineChart` (solid `--chart-1` line, soft `--chart-1` band for 21–35 days, dashed `--cycle` average line, hollow dots for cycles outside 15–60 days that are left out of averages), period length `BarChart` in `--cycle`, top symptoms as `rounded-full` `bg-chart-1` bars on a `foreground/8` track with `num` percentages, symptoms by phase as a table heat grid (`--cycle` mixed into transparent by share, `num` percentage text in every cell), mood by phase as 100% stacked bars on a `foreground/8` track (chart tokens plus `--tip` and muted ink, a legend and a "Mostly <mood> · n%" line per phase so colour is never the only cue) and flow by period day as a `BarChart` (Spotting…Heavy ticks). Each card shows its own dashed (`border-foreground/12`) "Log a few more…" empty state until it has enough data (2 finished cycles; 5 logged days); a cycle with nothing logged shows the History-style empty card. Read-only for everyone with access. **Sharing**: every Cycle page resolves `?owner=<userId>` and keeps it on in-section links (`CycleNav`, calendar month paging) while dropping it for the user's own data. The **person tile** (`CyclePersonSwitcher`, in the Cycle layout between the title and the tabs, so every tab shares it) is a full-width inset grouped row (`rounded-3xl bg-muted`, `min-h-15`) with a 40px avatar, "Your cycle" / `"<Name>'s cycle"` (`font-bold` 15px) and a muted 13px line with icon ("Private to you", "Shared with N people", or "View only" / "Can edit" · shared with you). With 2 or more options ("You" when tracking own cycle, plus each shared owner) the tile is a dropdown trigger with a chevron, opening a menu of "You" and "Shared with you" people that sets `?owner=` and keeps the current tab; with one option it is a static info tile. The pick is not remembered across visits. The dropdown trigger and `⋯` menu hover with `bg-foreground/5`. When a shared cycle is selected the tile carries the `⋯` options menu (`CycleShareMenu`, ≥ 40px touch target on phones) for toggling "Notifications" when the owner enabled period notifications and "Leave" with `ConfirmDialog`, navigating to `/app/cycle` afterwards; pages no longer show their own viewer banner. In **read-only** mode (`!canEdit`), all period write controls ("Log period", "End period", "Log today", "Start/End period here", "Edit period", History edit/delete) hide, `DayLogEditor` renders selected chips as full-contrast static labels and notes as plain text with no interactive controls, and someone else's empty cycle replaces the onboarding form with `"<Name> hasn't logged a period yet"`. Settings and **Share** (`CycleShareSheet`, opened via the "Share" button on Cycle Home) are owner-only even with edit access; the sheet pairs plain privacy copy with an email + View/Edit + `"Notify when a period starts or ends"` switch (on by default) form, a list of people with access (`UserAvatar`, name, email, `ChoiceSelect`, a per-person period notifications `Switch` with small muted `"Muted by them"` text when muted, and Remove with `ConfirmDialog`), and a "Shared with you" list with Leave (`ConfirmDialog`), a `"Notifications"` `Switch` (shown when the owner has notifications on; otherwise muted `"<Name> hasn't turned on notifications."`) and a one-line push hint linking to `/app/settings`. Personal preferences live in Settings › Cycle. `CycleSettingsForm` starts with separate “Mood notifications” and “Period notifications” switches (both on by default, saved across devices with “Save settings”, independent of shared alerts). Save is enabled only for changed fields and leaves other devices’ edits intact. The form shows the three lengths as an inset grouped list (label, hint, the `CYCLE_LIMITS` range in `num`, an 80px centred `NumberInput` and "days"); `CycleShareSheet` puts the add-person form and both people lists on the grouped fill (`rounded-3xl bg-muted`, `divide-foreground/7`); `PeriodSheet` groups "Has it ended?" and the last-day picker in one inset grouped list. Sheet footers use pill buttons, a muted Cancel and the violet main action, `h-12` on phones. Period rows and day logs show small muted `"Edited by <name>"` attribution whenever `updatedBy` is set. |

## Navigation

**Desktop (`md` and up)**

- **Sidebar** (`app-sidebar.tsx`), like a Mac app's source list: one
  rounded panel (`variant="floating"`, `rounded-[1.25rem]`, `bg-muted`, no
  ring or shadow) on every section, 16rem wide and resizable from its edge.
  - Header: the logo and "Rewind", a round primary + (New revision, the
    `CreateSheet` dialog), Hide sidebar (⌘B); then the workspace switcher
    (`OrgSwitcher`, hidden on Cycle, which is private to the user) and a
    white Search field with ⌘K. The switcher is a compact white `rounded-xl`
    row with a `ring-foreground/7` hairline and a soft shadow.
  - Sections: Home, Revise (badge: overdue plus due today, counted in the
    browser's time zone, also on the rail and the phone tab), Cycle (droplet
    in `hue-cycle`, when available) and Assistant. Rows are `h-8.5
    rounded-xl` with the icon in the section's hue; the current one is
    solid `bg-primary` with white text.
  - Then what the section adds (`panelSectionOf` in `nav-config.ts`):

    | Section | Below the sections |
    | --- | --- |
    | Home, Revise | **Categories**: All, each category (colour dot), Uncategorized, each with its open count in `num`; the pick is a `bg-foreground/8` row. Published by `RemindersHome`. The foot says only you can see your revisions |
    | Assistant | New chat and recent chats |
    | Cycle, Settings, Admin | Nothing; they bring their own navigation |

  - Foot: Admin (admins only), Settings, and the account (`UserMenu`
    `variant="sidebar"`: avatar, name and email; the menu opens upward).
- **Rail** (`app-rail.tsx`): only while the sidebar is hidden. CSS in
  `globals.css` hides it and sets `--rail-width` to 0 while the sidebar is
  expanded. It is fixed and `--rail-width` 4.75rem wide.
  - Top: the logo, Create (+), Search (⌘K).
  - Then the sections with a sliding active pill.
  - Foot: Show sidebar, Admin (admins only), Settings and the account menu.

  Search (⌘K, `command-menu.tsx`) jumps to a page or runs an action (New
  revision, switch theme); there is no content search.

  The page and the panel share view state through
  `src/components/app/panel-store.ts`: `useSharedState` for picks such as the
  reminders tab and category, and `setPanelValue` / `usePanelValue` for what a
  page publishes (its groups and categories). A page clears what it published
  when it leaves, so the panel never shows stale data. Panel pieces live in
  `panel-sections.tsx`.
- There's no top bar on desktop; pages draw their own.

**Phones**

- **Top bar** (`app-header.tsx`): `bar-glass`, no border: logo, section title, the workspace switcher (`OrgSwitcher compact`, shown to everyone here), a round Search button on `bg-muted`, and the account menu, which holds Settings (and Admin).
- **Tab bar** (`bottom-nav.tsx`): floats above the home indicator like iOS. A
  `bar-glass` capsule (62px, `shadow-float`) with Home · Assistant · Cycle
  (Cycle only when available), and a round violet **+** beside it that opens
  the New revision sheet (`CreateSheet`). The current tab's pill fills the tab in
  its section's soft hue and slides between tabs. `pb-safe-nav` clears it.
  - Assistant opens the chat as a drawer over the current page (`MobileDrawer`
    in `assistant-panel.tsx`); "Open as page" in its header goes to
    `/app/assistant`.
  - There is no More tab: Settings and Admin are in the account menu. The
    More drawer (`more-sheet.tsx`) is no longer reachable from the tab bar;
    when opened it shows Cycle, then Settings (and Admin) as iOS grouped lists
    (52px rows, tinted icon tile, chevron, "Current" on the page you're on).

**Settings** is one hub at `/app/settings` (`SettingsNav`, `SettingsHubList`
in `settings-nav.tsx`). From `md` up, a Mac-style segmented control (soft
`bg-muted` track, white sliding thumb with a hairline, the page's icon in
violet) sits above every Settings page. On phones the hub's large title reads
"Settings" and lists Account, Cycle, AI, Team and Backup as an iOS grouped list with
chevrons, then the General groups (Appearance, App, Revision); every other
page opens with a violet "‹ Settings" back button. Pages:

| Page | Path |
| --- | --- |
| General (Appearance, App, Revision) | `/app/settings` |
| Account (profile, about you: optional private gender, online status, email, password, sessions, connections, API keys) | `/app/settings/account` |
| Cycle (personal check-ins and typical lengths for owners, shared alert options for recipients) | `/app/settings/cycle` |
| AI | `/app/settings/ai` |
| Team | `/app/settings/team` |
| Backup | `/app/settings/backup` |

Settings › Cycle is available to every signed-in account. Shared cycles show the owner’s name, alert status and the same options menu as the Cycle person tile. Accounts without personal tracking or shares see an explanation of where shared alerts will appear.

When a visible page detects a newer deployment during presence polling, a single update toast offers Reload. Reloading is manual so the person can copy any unsaved changes first.

**Admin** is its own area at `/app/admin` (`src/app/app/admin/layout.tsx`),
apart from personal Settings and only for users with the app-wide `admin`
role. The layout checks the role, so its pages 404 for everyone else.
It's reached from the sidebar's or rail's Admin row, the account menu and ⌘K,
and has the same segmented control as Settings on every screen size
(`AdminNav` in `settings-nav.tsx`). Its pages use the same large titles,
grouped lists and stat cards (`rounded-3xl bg-muted`, a tinted icon, the
figure in `num`):

| Page | Path |
| --- | --- |
| Users | `/app/admin` |
| Server AI | `/app/admin/ai` |
| Backups | `/app/admin/backups` |

Admin › Backups links to Bull Board at `/api/admin/queues`, which opens in a
new tab with its own UI (not the design system) and 404s for non-admins.

The old `/app/profile`, `/app/ai`, `/app/organization` URLs (and their
`/app/v1/*` forms) redirect permanently to Settings; `/app/settings/admin(/ai)`
is rewritten to Admin (`next.config.ts`).

The interface lives at `/app` (Home), `/app/reminders`,
`/app/reminders/calendar`, `/app/cycle`, `/app/cycle/calendar`,
`/app/cycle/history`, `/app/cycle/insights`, `/app/assistant`, `/app/settings/*`
and `/app/admin/*`,
all in the one shell of `src/app/app/layout.tsx`. Pages used to live under
`/app/v1`; any `/app/v1/*` URL redirects to its `/app/*` page.

Navigation items, labels, icons and hues are defined once in
`src/components/app/nav-config.ts`.

## Patterns

- **AI connections.** Settings › AI and Admin › Server AI share a single-column
  grid of provider cards that expands to two columns at `md`. OpenAI and Claude
  have fixed endpoints. OpenRouter keeps its editable base URL. “Add
  OpenAI-compatible provider” adds a named card with its own API root, key
  and model list. The text and vision selectors and the assistant model picker
  use the same provider names. Each group in the picker loads independently.
  The default row shows the vision model for chats with images when configured.
  The Add button shows the limit at eight custom connections. Removing a card
  takes effect on save.

- **Lists:** rows sit in an inset grouped container (`rounded-3xl bg-muted`,
  `divide-foreground/7` between rows), with section headings outside it in
  `text-xl font-extrabold`.
  - Card mode uses a 2–3 column grid; cards lift by 2px and get `shadow-card` on
    hover.
  - Row actions (⋯) are always visible on touch and appear on hover only for
    `hover:hover` pointers.
- **Empty states:** illustration, a short friendly title, one sentence, and one
  clear call to action. A filter or search with no results offers a way to clear
  it.
- **Loading:** a skeleton shaped like the final layout. A spinner only inside the
  control that's working.
- **Errors:** a white card with a red hairline and an icon, saying what happened
  and the next step. Error pages use `ErrorState` with the "error" or "lost"
  illustration.
- **Destructive actions:** a confirm dialog (`ConfirmDialog`, an `AlertDialog`), red tile and solid red button. Trash
  is recoverable; "Delete forever" and "Empty trash" always confirm.
- **Sign-in options:** When configured, "Continue with Google" (`GoogleButton`)
  is a full-width outline button above the email form, separated by the
  "or with email" rule (`AuthDivider`). Settings > Account shows a grouped
  Google row when configured or connected. Disconnect is available only
  when the account also has a password.
- **Password recovery:** Log in offers “Set or reset your password”. Accounts
  without a password also have a “Set a password” row in Settings > Account.
  Both open `/reset-password`, with a single email field and the configured
  security check. The emailed link opens the same page with a new password
  field. Success and errors appear inline with a link back to login.
- **Apps and agents:** Settings > Account lists MCP apps (plug, indigo tile) and
  Agent Auth agents (bot, violet tile) as grouped rows with a Disconnect
  button and confirm dialog; the last row shows the MCP address (on a white
  chip) to copy. The
  consent page (`/consent`) and the agent approval page
  (`/device/capabilities`) share the auth layout: client mark, dotted link to
  the logo, the signed-in account card, a white "It will be able to" card and
  peer Deny / Allow buttons.
- **API keys:** Settings > Account lists personal keys (key, info tile) as
  grouped rows with a Revoke button and confirm dialog; the last row is a violet
  "New key" action row, and how to send a key is the footnote under the list.
  The key itself appears once, in a dialog with a Copy
  button, straight after it's made.
- **Team invitation** (`/app/invitations`): a grouped card with the mail tile,
  "You're invited", a large "Join <org>", a white inset list (Invited by, Role)
  and Decline / Accept pills (`h-12` on phones).
- **Destructive actions in Settings:** their own grouped card with red action
  rows (icon tile in `destructive`) and the explanation as the footnote; they
  still confirm with `ConfirmDialog`.
- **Feedback:** toasts (`goey-toast`, mapped to tokens) for results, and for
  failures of actions whose control is gone (menus, swipes, drags). In a form,
  dialog, panel or settings row the failure shows beside the control
  (`InlineError`, or `SettingsRow`'s `error`). Inline state
  for save status; a celebratory micro-moment only for completions.

## Accessibility

- A visible focus ring on everything interactive:
  `focus-visible:ring-3 focus-visible:ring-ring/40`.
- Icon-only buttons need `aria-label` (and usually `title`). Use text labels
  wherever an icon alone would be ambiguous.
- Never signal state by colour alone: pair it with an icon, text or weight.
- Menus, dialogs, sheets and tabs come from Base UI and are keyboard-operable.
  Keep that behaviour when wrapping them.
- Decorative SVG is `aria-hidden`.
- Every app page starts with a "Skip to content" link to `#main`.
- Text fields have a `name`, `autoComplete` (`off` unless it's a sign-in field)
  and, for emails, codes, links and search, `spellCheck={false}`. Errors are
  linked with `aria-describedby`, and a failed submit moves focus to the field.
- Submit buttons stay enabled until the request starts; validate on submit.
- `autoFocus` only with a mouse or trackpad (`useFinePointer`), so phones don't
  open with the keyboard up.
- Unsaved work warns before it's lost: `useUnsavedWarning` for closing the tab,
  `useDiscardGuard` for dismissing a revision form.
- Live regions hold a short status, never a whole list.
- Tabs, filters, pages and picked days live in the URL; use
  `history.replaceState` when nothing needs fetching.
- Text contrast meets WCAG AA in both themes. `primary-foreground` flips to near
  black in dark mode for that reason.

## Adding to the system

1. Add or change tokens in `globals.css`, in both `:root` and `.dark`.
2. Put reusable UI in `src/components/ui` (primitives) or
   `src/components/app` / `brand` (product pieces). Don't add page-specific
   overrides.
3. If a feature changes, update the in-app assistant too (see `AGENTS.md`).
4. Run `pnpm lint` and `pnpm build`.

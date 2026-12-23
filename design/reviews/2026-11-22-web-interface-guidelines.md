# Web Interface Guidelines review, 22 November 2026

Rules: Vercel `web-design-guidelines` skill (snapshot `434b7f9`). Line numbers
are from the review, before the fixes.

**High**: blocks or breaks use for someone, or loses data. **Medium**: a clear
guideline break that hurts use. **Low**: polish and copy.

## Result

Every finding is fixed, and a second review of each one found no high-severity
issue left, except for these, left as they are on purpose:

- **S4**: the Notes filter lasts while you move between notes; in the URL it
  would drop on every note opened.
- **O4**: resuming the last page needs the browser's storage, so it can only
  run after the first paint.
- **R5, D5**: long lists skip painting what's off screen
  (`content-visibility`) past 50 rows; the rows are still in the DOM.
- **A16**: a timed quiz is a choice the person made, so it has no pause. The
  countdown is announced.
- **T19**: example values (emails, addresses, masked secrets) keep no `…`.

Not findings, by project convention: sentence case, straight apostrophes,
dates in the format the person chose, delete-with-Undo.

## Shell (on every page)

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| S1 | High | `sidebar-section.tsx:219` | More sheet rows: Pin, Trash and Copy link only by swipe or long press |
| S2 | Medium | `app/layout.tsx:121` | No skip link to the main content |
| S3 | Medium | `command-menu.tsx:380,605` | Search lacks `autoComplete`, `spellCheck`; result count not announced |
| S4 | Medium | `panel-sections.tsx:115` | Notes category filter isn't in the URL |
| S5 | Medium | `ui/dialog.tsx:99,130` | Close button 32px on phones |
| S6 | Medium | `globals.css` | No `touch-action: manipulation`, tap highlight or page overscroll rules |
| S7 | Low | `ui/dialog.tsx:120`, `alert-dialog.tsx:100` | Tall dialogs clip on short windows |
| S8 | Low | `command.tsx:93`, `dropdown-menu`, `context-menu`, `select`, `sidebar.tsx:460`, `app-rail.tsx:108`, `command-menu.tsx:420` | Scrolling overlays without `overscroll-contain` |
| S9 | Low | `command.tsx:34` | `...` for `…` |
| S10 | Low | `create-sheet.tsx:125` | Doc tile has no offline message |
| S11 | Low | `panel-sections.tsx:167` | Failed tags load reads as "no tags" |
| S12 | Low | `app-rail.tsx:90,125`, `app-sidebar.tsx:134` | ⌘ shortcuts shown on every platform |
| S13 | Low | `org-switcher.tsx:86` | Label hides the visible workspace name |
| S14 | Low | `app-sidebar.tsx:119`, `panel-sections.tsx:39` | Panel headings start at h3 |
| S15 | Low | `command-menu.tsx:294` | Icon with a label but no role |
| S16 | Low | `date-time-picker.tsx:36` | `new Date()` in render |
| S17 | Low | `side-panel.tsx:53` | Close icon not `aria-hidden` |

## Overview (Home)

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| O1 | Low | `reminders-home.tsx:561,732` | "New reminder" where everything else says revision |
| O2 | Low | `reminders-home.tsx:569` | `aria-live` re-reads the whole list on every check-off |
| O3 | Low | `reminders-home.tsx:260` | Calendar's "List" always returns Home, also from Revise |
| O4 | Low | `resume-last-page.tsx:43` | Home flashes before the last page opens |

## Revise

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| R1 | High | `category-picker.tsx:492` | A failed category save is invisible once the picker closes |
| R2 | High | `reminder-dialog.tsx:210` | Esc, outside tap, swipe or reload loses a typed revision |
| R3 | High | `reminder-dialog.tsx:908`, `repeat-field.tsx:535,599` | Number fields can't be cleared and retyped |
| R4 | Medium | `reminders-home.tsx:132` | Tabs aren't in the URL |
| R5 | Medium | `reminders-home.tsx:682` | Open list renders every card |
| R6 | Medium | `reminder-panel.tsx:681`, `reminder-dialog.tsx:927` | Errors not announced or linked to their field |
| R7 | Medium | `reminder-dialog.tsx:389`, `snooze-sheet.tsx:281` | Save or Snooze disabled with no stated reason |
| R8 | Medium | `reminder-dialog`, `reminder-panel`, `category-picker`, `quick-add`, `snooze-sheet`, `repeat-field` | Fields lack `name`, `autoComplete`; `autoFocus` on phones |
| R9 | Medium | `quick-add.tsx:127` | The date it read isn't announced |
| R10 | Low | `reminders-home.tsx:659` | Tabs without panels |
| R11 | Low | `reminders-home.tsx:210` | A failed Undo is silent |
| R12 | Low | `reminders-home.tsx:163` | `?add=` stays, so Back reopens the panel |
| R13 | Low | `month-calendar.tsx:69,106,226` | Picked day not in the URL; no `aria-busy`; whole day re-read |
| R14 | Low | `reminders-home-data.tsx:23` | Default month from the UTC date |
| R15 | Low | `snooze-sheet.tsx:308` | "Open note" races a second navigation |
| R16 | Low | `reminder-dialog.tsx:523,666` | Labels that point at no control |
| R17 | Low | `repeat-field.tsx:596` | Radio text is a dead zone |
| R18 | Low | `reminder-avatar.tsx:190,249`, `reminder-panel.tsx:699` | Raw ids as names; fixed `id` can repeat |
| R19 | Low | `reminder-panel.tsx:274,571,754`, `repeat-field.tsx:817` | "reminder" copy; labels not starting with the visible text |
| R20 | Low | `load-more.tsx:57`, `category-picker.tsx:276` | Loading not announced; list without `overscroll-contain` |
| R21 | Low | several | Placeholders without `…` |

## Docs (list, doc page, editor, shared page)

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| D1 | High | `note-editor.tsx:485` | Closing the tab with unsaved or failed edits loses them without warning |
| D2 | High | `table-view.tsx:187,195,197`, `mermaid-diagram.tsx:386`, `frontmatter.tsx:473` | Deleted at once; phones have no undo |
| D3 | High | `sidebar-docs.tsx:1219` | 16px twistie is the only way to expand a doc by touch |
| D4 | Medium | `note-editor.tsx:981` | Doc page has no h1 |
| D5 | Medium | `sidebar-docs.tsx:1036` | Tree renders every row |
| D6 | Medium | `share-dialog.tsx:244,263` | Invite field attributes, blank and failed invite handling |
| D7 | Medium | `html-block.tsx:199` | A bad embed link does nothing, silently |
| D8 | Medium | `ai-menu.tsx:228` | AI progress and result not announced |
| D9 | Medium | `find-replace.tsx:345` | Bad pattern has no message; attributes |
| D10 | Medium | `sidebar-docs.tsx:901,1243`, `insert-menu.tsx:59`, `frontmatter.tsx:341`, `format-menu.tsx:91`, `editor-toolbar.tsx:193`, `note-editor.tsx:790,828`, `math.tsx:160`, `mermaid-diagram.tsx:346`, `html-block.tsx:318`, `move-doc-dialog.tsx:211` | Fields lack `name`, `autoComplete`, `spellCheck` |
| D11 | Low | `note-editor.tsx:509,1153` | Smooth scroll ignores reduced motion |
| D12 | Low | `note-editor.tsx:896,1186` | "Back to untitled"; straight quotes |
| D13 | Low | `star-button.tsx:26`, `note-editor.tsx:1138`, `callout.tsx:419` | Label and state say it twice, in conflict |
| D14 | Low | `code-block.tsx:454` | Code can be auto-translated |
| D15 | Low | `public-doc.tsx:14,27` | Empty until hydrated; long titles overflow |
| D16 | Low | `wikilink.tsx:101` | Dead `#` link on the shared page |
| D17 | Low | `slash-menu.tsx:245,252` | Duplicate keys; highlighted option not announced |
| D18 | Low | `table-view.tsx:224` | "Row" and "Column" buttons ambiguous |
| D19 | Low | `html-block.tsx:56` | Embeds have no title |
| D20 | Low | `file-attachment.tsx:233` | Progress bar without values |
| D21 | Low | `mermaid-diagram.tsx:365` | Error not linked to its field |
| D22 | Low | `doc-tabs.tsx:141` | Tabs reorder by drag only |
| D23 | Low | `item-list.tsx:85` | Faint focus, same as hover |
| D24 | Low | `doc-toc.tsx:413` | Ref written in render |
| D25 | Low | `share-dialog.tsx:224`, `doc-toc.tsx:187`, `insert-menu`, `slash-menu`, `ai-menu`, `mermaid`, `shortcuts-dialog` | No `overscroll-contain` |
| D26 | Low | `docs/page.tsx:37` | Copy names only the drag |

## AI assistant

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| A1 | High | `ui/command.tsx:71` | Picker search has no visible focus |
| A2 | High | `assistant-panel.tsx:1074` | Phones can't type a new line: Enter always sends |
| A3 | Medium | `composer-pickers.tsx:255,337,418,559` | Search named only by placeholder; `autoFocus` covers the list on phones |
| A4 | Medium | `composer-pickers.tsx:276…`, `command.tsx:161` | Picked items not exposed to screen readers |
| A5 | Medium | `assistant-panel.tsx:360` | Focus opens the phone keyboard on open |
| A6 | Medium | `assistant-panel.tsx:1074`, `question-card.tsx:407` | `name`, `autoComplete`, `enterKeyHint` |
| A7 | Medium | `assistant-panel.tsx:1525`, `composer-images.tsx:143` | Images without size or lazy loading |
| A8 | Medium | `composer-images.tsx` | Failed upload has no visible message |
| A9 | Medium | `assistant-panel.tsx:657` | Waiting approvals and questions not announced |
| A10 | Medium | `chat-history.tsx:40`, `composer-pickers.tsx:227,535` | Failed loads read as empty |
| A11 | Low | `assistant-panel.tsx:1083,1412,1714,1330` | Copy: placeholder, "Thinking", next step, first person |
| A12 | Low | `assistant-panel.tsx:1440`, `ui/code-block.tsx` | Copy result not announced; failure has no next step |
| A13 | Low | `assistant-panel.tsx:254,569,1177` | Focus lost on close; model button lacks `aria-haspopup` |
| A14 | Low | `assistant-panel.tsx:1222` | Send disabled with no reason while images upload |
| A15 | Low | `assistant-provider.tsx` | Unsent draft lost on reload |
| A16 | Low | `question-card.tsx:222,399` | Timer can't be paused; countdown not announced |
| A17 | Low | `edit-card.tsx:140,199` | Removed text by strike only; undo error truncated |
| A18 | Low | `tool-row.tsx:280,390,525` | Raw tool names; ids and JSON translatable |
| A19 | Low | `sources.tsx` | `//host` treated as internal; link target under 40px |
| A20 | Low | `chart-block.tsx` | Chart has no name or text summary |
| A21 | Low | `message-scroller`, `reui/code-block.tsx:663,1882,2107` | Duplicate region name; `...`; copy hidden on touch |

## Settings

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| T1 | High | `api-keys.tsx:263` | Esc or an outside tap loses the only view of a new key |
| T2 | High | `org-manage.tsx:492`, `api-keys.tsx:68` | Server and browser render different dates (hydration mismatch) |
| T3 | High | `revision-settings.tsx:609` | Phone number pad has no comma, so only one day can be typed |
| T4 | Medium | `api-keys.tsx:189` | Not a form: Enter does nothing; attributes; `autoFocus` on phones |
| T5 | Medium | `api-keys.tsx:205` | 32px, 14px selects: small target, iOS zoom |
| T6 | Medium | `profile-forms.tsx`, `create-org-dialog.tsx`, `org-manage.tsx`, `revision-settings.tsx`, `agent-approval-form.tsx` | Fields lack `name`, `autoComplete`, `spellCheck` |
| T7 | Medium | `profile-forms.tsx:338`, `login-form.tsx`, `signup-form.tsx`, `agent-approval-form.tsx`, `revision-settings.tsx:650` | Errors not linked to the field; focus doesn't move |
| T8 | Medium | `ai-settings-form.tsx:603`, `web-search-form.tsx:300` | Error at the end of a long form, off screen |
| T9 | Medium | `login-form.tsx:133`, `signup-form.tsx:197` | Links swallow Ctrl/middle click |
| T10 | Medium | `login-form.tsx:120`, `signup-form.tsx:185` | Submit disabled before any request, no reason |
| T11 | Medium | `backup-settings.tsx:129,450,466` | Same label on every row; status changes not announced |
| T12 | Low | `profile-forms.tsx:205,315`, `org-manage.tsx:154` | Save disabled while unchanged |
| T13 | Low | `login-form`, `signup-form`, `org-manage` | First-person copy |
| T14 | Low | `connections.tsx:131`, `api-keys.tsx:271`, `error-state.tsx:67`, `team/page.tsx:92`, `org-manage.tsx:249` | Codes translatable; MCP address has no copy button |
| T15 | Low | `org-manage.tsx:141` | No warning that links change with the URL name |
| T16 | Low | `ai-settings-form.tsx:447` | Text button under 40px |
| T17 | Low | `invitations/page.tsx:81` | Long names overflow |
| T18 | Low | `app-settings.tsx:85` | "Install" is both title and button |
| T19 | Low | several | Placeholders without `…` |

## Admin

| # | Severity | Where | Issue |
| --- | --- | --- | --- |
| M1 | High | `users-admin.tsx:370` | Make or remove admin happens at once, with no confirmation |
| M2 | Medium | `users-admin.tsx:98` | Search, page and filter not in the URL |
| M3 | Medium | `users-admin.tsx:252,481` | Changes not announced; no loading state or retry |
| M4 | Medium | `users-admin.tsx:224,642,723` | Field attributes; browser fills in the admin's own email |
| M5 | Low | `users-admin.tsx:853,868` | `overscroll-contain`; same label on every Revoke |
| M6 | Low | `impersonation-banner.tsx:54` | "Stop" is vague |

Settings T8 also applies to Admin › Server AI, which uses the same forms.

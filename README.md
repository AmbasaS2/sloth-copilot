# ST Copilot (Sloth) / 게으름뱅이 코파일럿

[English](#sloth-fork) | [한국어](#게으름뱅이-포크)

## 게으름뱅이 포크

원본 [ST-Copilot](https://github.com/Supker/ST-Copilot)을 기반으로 한 경량화 포크입니다.

- 실리태번 테마를 기본으로 사용합니다. 설정에서 테마 연동을 비활성화하면 기존 커스텀 테마를 사용할 수 있습니다.
- 실리태번 언어 따르기, 한국어, 영어를 선택할 수 있습니다. 언어 변경 후 새로고침이 필요합니다.
- 코파일럿을 열거나 실제 기능을 요청할 때 세션을 불러옵니다. 사용하지 않는 채팅에서는 불필요한 세션 초기화와 토큰 계산을 줄입니다.
- 메인 채팅 핀 버튼 및 상세 토큰 계산은 선택 기능입니다.
- 독립적인 조회는 한 번의 모델 응답에 묶고, 같은 응답 내 중복 로컬 조회를 건너뜁니다.
- 디버그 로그는 메모리에 보관하고 사용자가 요청할 때만 다운로드합니다. 기존 세션 파일은 자동 삭제하지 않습니다.
- 설정의 코파일럿 인격에서 슬로스 더 매니저, 집요정 티포, 사악한 AI 띠니 중 선택하거나 직접 인격을 작성하여 저장할 수 있습니다. 실제 사용자 정보는 인격과 RP 페르소나를 구분하여 유지합니다. 카오모지와 이모지는 대화에만 적용되며 도구 및 수정 블록의 형식을 변경하지 않습니다.
- 도구의 기본 추가 호출 라운드는 3회입니다. 동일한 로컬 조회는 성공 및 실패 여부와 무관하게 같은 응답에서 반복 실행하지 않습니다. 중복 요청만 남거나 라운드 한도에 도달하면 도구 없이 최종 답변을 요청합니다. 기존 사용자가 설정한 라운드 수는 유지합니다.
- 단순 조회는 세션을 생성하지 않습니다. 메시지 전송이나 명시적인 세션 생성 및 편집 시에만 필요한 데이터를 만듭니다.

- 창 열기, 닫기, 최소화는 브라우저에만 기억합니다. 컨텍스트 범위는 사용자가 변경할 때만 저장합니다. 기본 테마와 기본 프롬프트 전문은 자동 저장하지 않습니다.

- 공통 설정, 인격, API 연결을 먼저 표시하고 고급 설정은 접을 수 있습니다. 인격을 선택한 뒤 필요한 경우에만 직접 수정합니다. 데이터 관리와 복구는 별도 콜아웃에 모았으며, 접힘 상태는 설정 파일에 저장하지 않습니다.

### 데이터 저장 및 복구

대화는 기존 실리태번 사용자 파일에 보관됩니다. 메모리, 만료 정보, 통계, 컨텍스트 핀, 세션 태그, 즐겨찾기 및 구버전 세션 데이터는 `user/files/sloth_copilot-data-v1.json`에 분리됩니다. 실제 변경 사항이 있는 경우에만 저장하며, 이전 설치본의 설정과 연결된 대화는 별도 저장 영역으로 복사하며 원본은 유지합니다. 저장 실패 또는 충돌이 발생하면 설정의 저장소 상태에서 재시도하거나 복구 데이터를 내보낼 수 있습니다. 다른 기기의 변경 사항이 감지되면 자동으로 덮어쓰지 않습니다. 이전 형식이나 부모 채팅의 파일은 자동 복사하지 않으며, 세션 파일 메뉴에서 복사하거나 연결을 해제할 수 있습니다. 교체 전 백업을 권장하며, 두 기기에서 동시에 편집하는 경우 서버의 파일 API에는 원자적 동시 저장 보장이 없으므로 주의하세요.

**설치:** 이 저장소의 URL을 사용하세요. 원본과 설정 키, 세션 데이터 및 UI ID를 공유하므로 두 버전을 동시에 설치하지 마세요. 교체 전 데이터 백업을 권장합니다.

주요 화면, 대화 만들기 창, 알림과 확인창을 한국어로 사용할 수 있습니다. 외부 API의 기술적인 오류 원문이나 일부 고급 화면의 동적 문구는 영어로 표시될 수 있습니다. 모델 프롬프트와 사용자 데이터는 번역하지 않습니다.

한글 조합 중 엔터를 눌러도 메시지가 전송되지 않습니다. 기존 대화 연결이 없고 이전 파일의 존재 여부를 확인할 수 없을 때는 새 대화를 시작하는 선택지가 표시됩니다. 기존 파일이나 RP 메시지를 자동 삭제하지 않습니다.

## Sloth fork

A lightweight fork of [ST-Copilot](https://github.com/Supker/ST-Copilot), with SillyTavern theme synchronization, Korean/English UI, demand-driven session loading, optional roleplay pins and detailed token estimates, batched tool requests, and duplicate local lookup suppression. Language changes apply after a reload. Original custom themes remain available when synchronization is disabled.

Choose Sloth the Manager, Tifo the House Elf, Ddini the Wicked AI, or save a custom personality. Built-ins remain in code; the Human profile is shared independently of the roleplay persona. Kaomoji and emojis are limited to conversation, not machine-readable blocks. The default maximum is three tool follow-up rounds; a repeated-only or last round finalizes without further tools. Existing round limits remain configurable. Reading or opening a view does not implicitly create a session. Auxiliary data (memories, expiration counters, statistics, pins, tags, favorites and legacy session data) lives in `user/files/sloth_copilot-data-v1.json`. The fork copies settings and linked chat sessions into its own storage and keeps the originals intact; failed or conflicting writes can be retried or exported in Settings. Simultaneous cross-device edits are not atomically protected by the host file API. Window visibility is device-local; context depth changes only by user action. Built-in theme and prompt text are not automatically copied to host settings. Existing older or inherited session files require an explicit copy or detach. When no conversation is linked and the server cannot verify a guessed older filename, users can explicitly start a new conversation without deleting existing files. IME confirmation never submits the composer or a dialog.

Do not install both versions simultaneously: settings, session storage and UI identifiers are shared. Back up existing data before replacing the original. Existing session files are never automatically deleted. Some advanced dynamic UI strings still fall back to English; prompts and user data remain untouched.

The original documentation and attribution are retained below. Licensed under AGPL-3.0.

---

# Original ST-Copilot documentation
![Banner](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/Banner.png)

[![SillyTavern Extension](https://img.shields.io/badge/SillyTavern-Extension-blue.svg)](https://docs.sillytavern.app/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-green.svg)](LICENSE)

Let's be honest: keeping track of roleplay lore, remembering NPC motivations, and fighting writer's block gets tiring fast.

**ST-Copilot** is a floating Out-Of-Character (OOC) assistant built right into SillyTavern. Talk through your story, inspect what gets sent to the model, and let the AI draft edits to your characters, lorebooks, chats, or presets — all without interrupting the main roleplay.

---

## What can it do?

| Feature | What it's for |
| :--- | :--- |
| **OOC Chat** | Brainstorm plot twists, analyze scenes, or ask questions outside the RP. |
| **AI Editing** | Draft edits for Characters, Lorebooks, Chat messages, and Preset Prompts with diff review and Undo/Redo. |
| **Worldbuilding Tools** | Lorebook Manager, visual Knowledge Graph, and Activation Inspector. |
| **Context Control** | `Ctx` slider, message picker, Context Pins, and a live Raw Context Payload viewer. |
| **Tools & Memory** | Copilot can search your chat, lore, and extension docs, and remember your preferences across sessions. |
| **Workspace** | Multiple sessions per chat, Quick Prompts, Command Palette (`Alt+Shift+P`), Ghost Mode, themes, and stats. |

---

## Visual Tour

### 1. The Command Center
![MainWindow](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/MainWindow.jpg)

Your main workspace, completely separate from the roleplay chat.

*   **Top bar:** Search (`Ctrl+F`), **Ghost Mode** (translucent & click-through), Managers menu, and Settings.
*   **Sessions:** Keep multiple chats per RP — tag, pin, branch from any message, or open temporary sessions.
*   **`Ctx` slider:** Control how many recent RP messages Copilot sees.
*   **Chat controls:** Streaming, reasoning blocks, swipes, regenerate, continue, edit without regenerating, single-swipe delete, and file/image attachments.
*   **Bottom bar:** **Raw Context** inspector and **Quick Prompts** bar.

> **Wait, does it write the story for me?**
> No. Copilot stays strictly Out-Of-Character by default and won't write dialogue or actions for you or the character.

---

### 2. Settings & API Routing
![Settings](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/SettingsGlobal.png)

*   **Separate model:** Use your current SillyTavern API, a different Connection Profile, or a Custom Endpoint (URL, model, key).
*   **Context toggles:** Pick what Copilot can read — character fields (Creator's Notes are off by default), Author's Note, Dialogue Examples, Preset Prompts, User Persona, last-message swipes, regex cleanup, and `summaryception` / `aspect:evolutia`.
*   **Editable prompts:** Customize any built-in prompt. When an update changes a default, an **Updated** badge and **Preview default** diff let you check what changed without losing your edits.

> **What if I only want different settings for one chat?**
> Use **Session Overrides** in Settings to change the model, context depth, or rules just for that session.

---

### 3. Proposed Changes & Change Journal
![ProposedChanges](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/ProposedChanges.png)

Ask Copilot to edit a character card, lorebook entry, chat message, or preset prompt. Nothing changes in SillyTavern until you approve it.

*   **Review cards:** Expand a card, check the side-by-side diff, edit the draft inline, then Apply or Reject (individually or all at once).
*   **Token-friendly patches:** Uses smart search-and-replace anchors instead of rewriting whole blocks. Handled blocks are stripped from future requests automatically.
*   **Works across SillyTavern:** Solo & group characters (plus creating new cards from scratch), Lorebooks & Outlets, Chat history (patch, bulk-replace, regex, hide, delete, rename), and Preset Prompts.

![ChangeJournal](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/ChangeJournal.png)

*   **Change Journal:** Logs applied edits with before/after diffs and **Undo / Redo** (checks the current text first so it won't overwrite your later manual edits).

> **What if I apply an edit and regret it?**
> Open **Change Journal** from the menu and click **Undo**.

---

### 4. Lorebook Manager, Knowledge Graph & Activation Inspector
![LorebookManager](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/LB.png)

*   **Lorebook Manager:** Edit entries, triggers, outlets, and native World Info settings. See which entries are in context, or override any book/entry to Always On, Always Off, or Auto-keywords.

![LBKGraph](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/LorebookKnowledgeGraph.png)

*   **Knowledge Graph:** Interactive map of your lorebook entries. A local analyzer finds links from your text automatically; search, filter, switch layouts, use the mini-map, and edit links by hand.

![LorebookActivationInspector](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/LAI.png)

*   **Activation Inspector:** See *why* each entry triggered (or didn't) — keyword sources, scan passes, recursive paths, and entry decisions.

> **Do the Knowledge Graph or Activation Inspector spend tokens or change activation rules?**
> No. Both run locally in your browser with zero AI calls, and neither alters SillyTavern's activation rules.

---

### 5. Character Manager & Prompt Manager
![Character](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/CharacterManager.png)
![PromptManager](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/PromptManager.png)

*   **Character Manager:** Edit character fields and choose which fields Copilot can read per character (works in group chats too).
*   **Prompt Manager:** Edit and drag-to-reorder prompts in your active Chat Completion preset, toggle which ones Copilot sees, and check token estimates and macros. Saves a backup of the original text before your first edit.

> **Do edits in these managers change my real SillyTavern files?**
> Yes. Clicking save writes directly to your SillyTavern character, lorebook, or preset.

---

### 6. Tools & Persistent Memory
![MemoryManager](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/MemoryManager.png)

*   **Agentic Tools:** When enabled, Copilot can search chat and lorebooks, read recent messages or character fields, ask you a question mid-reply (`ask_user`), read installed extension READMEs (local first, optional GitHub fallback), and inspect mounted extension settings. Each tool can be toggled individually.
*   **Persistent Memory:** Save preferences and notes scoped to **Global**, **Character**, **Chat**, or **Session**. Lock important notes, mark temporary ones, require manual approval before Copilot saves a memory, and review consolidation proposals.

> **Can extension tools change my settings or read API keys?**
> No. Settings inspection is read-only and redacts credential fields.

> **Memory vs. Context Pins — what's the difference?**
> **Context Pins** keep an exact chat message verbatim in context. **Memory** is for short notes and rules you want kept separately.

---

### 7. Surgical Context & Payload Inspector
![MsgsPayload](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/MsgsPayload.png)

*   **Pick Context Messages:** Handpick exact RP messages (or select by sender) instead of using the `Ctx` slider.
*   **Context Pins:** Pin key RP or Copilot messages so they stay in context. Pins track edits and clear if the source message is deleted or swiped.

![RawContextPayload](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/RawContext.png)

*   **Raw Context Payload:** Inspect the exact text or JSON sent to the model — with a section tree, search, source links, and estimated token counts per section.

---

### 8. Quick Prompts, Stats & Themes
![QuickPrompts](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/QP.png)

*   **Quick Prompts & Command Palette:** Add clickable shortcut buttons with custom icons and macros (`{{char}}`, `{{user}}`), or press `Alt+Shift+P` to jump anywhere from the keyboard.

![Stats](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/Stats.png)

*   **Usage Stats:** Interactive SVG charts for messages, regens, sessions, tokens in/out, quick prompts, and edits across Global, Character, or Chat scopes.

![Theme](https://raw.githubusercontent.com/Supker/ST-Copilot/9e91371fd2a0371953620b06deff761257ab39ab/Assets/Github/Theme.png)

*   **Themes & UI:** Built-in presets (*Dark Sky*, *Glass*, *Hacker*, *Native ST*), full color picker, image/video backgrounds with dimming, custom shortcuts, Low Performance Mode, and JSON theme import/export.

> **Where are my sessions saved?**
> Automatically as JSON files in SillyTavern's `user/files` folder on your server, so clearing browser data won't delete them. Use **Session files** to inspect the link, recover drafts, or export backups.

---

## Installation

1. In SillyTavern, open **Extensions -> Install Extension**.
2. Paste:
   ```
   https://github.com/Supker/ST-Copilot
   ```
3. Refresh SillyTavern.
4. Open **ST-Copilot** from the Extensions menu, the floating dock icon, or **`Alt+Shift+C`**.

First launch includes an optional short tour (replayable anytime via **Settings -> Start tutorial**).

---

## Changelog History

### V3.0.0

*   **Prompt Manager & Proposals:** Manage the active SillyTavern Chat Completion preset, select context prompts, reorder them, and review AI prompt edits with the shared proposal cards, inline draft editing, diffs, and apply/reject notifications.
*   **Change Journal:** Object-based change history with saved before/after diffs and guarded Undo/Redo.
*   **Memory Manager:** Expanded organization across Global, Character, Chat, and Session scopes with temporary/locked states, manual approval, and consolidation proposals.
*   **Context Pins:** Pin roleplay or Copilot messages with source navigation, edit sync, and automatic cleanup on delete or swipe.
*   **Lorebook Knowledge Graph:** Local link analyzer, manual relationships, layouts, mini-map, fullscreen view, and saved preferences.
*   **Activation Inspector:** Trace keyword sources, scan passes, recursive paths, and entry decisions with multi-select filters and saved path limits.
*   **Extension Tools:** Read installed extension READMEs and linked Markdown guides (with public GitHub fallback) and inspect mounted extension settings read-only with redacted credentials.
*   **Sessions & Swipes:** Tags, pinning, branching, session file recovery controls, and deleting individual response swipes.
*   **Payload Inspector:** Searchable section tree, token estimates, source links, and restored scroll position.
*   **Onboarding & Prompts:** Optional beginner tour (replayable in Settings), illustrated About page, and default-prompt update badges with side-by-side diff previews.
*   **Polish:** Mobile dialog and editor improvements, session file scrolling, synced configuration, and refined animations.

<details>
<summary>Earlier releases</summary>

### V2.9.0
*   **Character Manager:** Introduced a comprehensive manager to edit character fields and define granular context inclusion rules for each character.
*   **Group Chat Intelligence:** Copilot can now target and modify individual character data within group chats.
*   **Navigation Overhaul:** Integrated a new burger menu in the tools panel for quick access to Lorebook and Character managers.
*   **Local UI Persistence:** Window size and position are now saved locally in the browser, ensuring your layout persists across sessions.
*   **UI & UX Refinement:** Fixed "New Session" modal layering issues, resolved chat auto-scroll glitches, and patched "Proposed Changes" visual bugs.
*   **Stability:** Implemented various API and UI fixes for a more robust experience.

<details>
<summary><b>Previous Updates (v1.7.0 - v2.8.3)</b></summary>

### V2.8.3
*   **Multi-Query Search:** Enhanced search tools to support multiple queries at once, improving the efficiency of information gathering.
*   **Session & Lorebook Stability:** Fixed critical session deletion bugs and resolved an issue where proposed lorebook changes would persist after being applied.
*   **World Info Drawer:** Patched several bugs in the extension (Special thanks to @Haruny for their time and effort in debugging).
*   **UI/UX Improvements:** Restored missing lorebook source icons and fixed various display/layout issues for a cleaner experience.

### V2.8.2
*   **Character Management:** Expanded AI capabilities to read and modify Character Name, Main Prompt Override, and Post-History Instructions.
*   **Lorebook Tools:** Introduced `get_lorebooks` and enhanced `search_lorebook_entries` with `is_constant` and `is_outlet` parameters.
*   **Autonomous Outlets:** The LLM can now manage Lorebook Outlets (Reset Lorebook Prompt to default to provide necessary context).
*   **Chat & Sessions:** Added chat renaming support and resolved critical session deletion/overwrite bugs.
*   **Maintenance:** Improved token tracking accuracy and optimized internal save logic.

### V2.8.1
*   **World Info Outlets:** Added full support for the `{{outlet::name}}` macro syntax, enabling dynamic content injection directly from World Info entries.
*   **UI/UX Refinement:** Optimized the layout of the settings menu by repositioning tab navigation buttons for a more intuitive user experience.
*   **Bug Fixes:** Resolved several minor stability issues and addressed UI regressions found in the previous version.

### V2.8.0
*   **Tools & Agency:** Copilot is now agentic! It can independently gather and process information to provide more accurate and context-aware responses.
*   **Persistent Memory:** Introduced long-term memory that persists across sessions. You can scope memory to **Global**, **Character-specific**, **Chat-specific**, or **Session-only**.
*   **Smart Anchor Detection:** Implemented a new *Tokenized Sliding Window Levenshtein* algorithm. This ensures "Proposed Changes" are applied accurately even if the LLM makes minor formatting errors.
*   **UI/UX Overhaul:** 
    *   Redesigned **Stats Window** with smoother animations and better optimization.
    *   Refreshed the **Settings UI** within SillyTavern.
    *   Added **Font Size** adjustment and a toggle for **Hidden Messages**.
*   **Context Enhancements:** Added support for including all swipes of the last message in the context.
*   **Extension Support:** Full compatibility for `summaryception` and `aspect:evolutia`.
*   **Optimization & Fixes:** 
    *   Refined all internal prompts to be more token-efficient.
    *   Added **Custom Endpoint** support in connection profiles.
    *   Fixed UI displacement when opening DevTools.
    *   Resolved the bug where system messages disappeared after applying proposed changes.

### V2.7.2
*   **Shortcuts Overlay:** Added a dedicated "Shortcuts" configuration window in the settings panel for better accessibility.
*   **Context-Aware Search:** Improved the search shortcut logic; it now triggers exclusively when the Copilot window is focused to prevent global key conflicts.
*   **Character Factory Fixes:** Fixed critical bugs related to character creation and data integrity.
*   **Asset Optimization:** Optimized background storage and handling for faster load times and reduced memory usage.

### V2.7.1
*   **Character Tagging:** Added the ability to modify the "tags" field for already existing characters.
*   **Low Performance Mode:** Introduced a new toggle to optimize resource usage on lower-end hardware.
*   **Session Stability:** Completely overhauled the session saving system to prevent spontaneous session loss and data corruption.
*   **General Optimization:** Improved core logic for better performance and overall stability. Fixed AI Generation errors.

### V2.7.0
*   **Proposed Chat Edits:** A powerful new way to bulk-modify, delete, or hide message ranges. Just ask Copilot to "change the name Elara to Sarah in the last 10 messages" or "hide all mentions of the tavern."
*   **File Attachments & Vision:** Directly upload text files and images to Copilot. Features an internal viewer and supports both direct vision models and the Image Captioning extension.
*   **Message Swiping:** Copilot responses now support regeneration and swipes, allowing you to navigate through different iterations of a reply.
*   **Multimedia Backgrounds:** Customize the Copilot interface with image or video backgrounds (local or URL) including adjustable dimming for better readability.
*   **Character AI Enhancements:** Added support for the **tags** field during character creation and significantly improved generation prompts (credits to @realevernever).
*   **Advanced Overrides & Sync:** Lorebook, Character, and Chat AI settings are now fully synced with Configuration Profiles and accessible via Session Overrides.
*   **UX Improvements:** Added an "Always Off" state for Lorebooks, sender-based group selection in the Context Picker, and focus-aware completion sounds.
*   **Refinements:** Optimized connection profile switching and fixed theme compatibility for list markers and hidden messages.

### V2.5.1
*   **Continue Button:** Added a dedicated button to continue the last Copilot message.
*   **Debug File Support:** You can now save a full debug log from the settings menu to help with troubleshooting. *Note: Export the log before refreshing the page, as it clears on reload.*
*   **Streaming Scroll Fix:** Users can now scroll up to read previous messages without being snapped back to the bottom while the AI is streaming.
*   **Fixes:** Implemented a potential fix for the "profile not found" error.

### V2.5.0
*   **Massive Token Optimization:** Completely overhauled the "Proposed Changes" system. Instead of rewriting entire text blocks, it now uses a smart search-and-replace method, reducing token consumption by over 80%! *(Huge thanks to @Steel-skull on GitHub!)*
*   **Character Card Creator & Editor:** You can now create characters entirely from scratch or edit existing card fields (Description, Personality, Scenario, First Message, Alternate Greetings, and more) directly inside the extension.
*   **Robust Parsing:** Significantly improved parsing logic for "proposed changes" blocks to successfully apply edits even if the AI makes formatting mistakes.
*   **Session Export & Import:** Easily back up, share, or transfer your sessions. Under-the-hood session saving has also been rewritten to be much more efficient.
*   **UI, Sounds & Polish:** Added a generation-complete sound notification, a soothing "wobble" physics effect when dragging windows, smooth interactive chart animations in Stats, and new Streaming modes (Auto, Force On, Force Off).
*   **Lorebook Updates:** Added a "constant" parameter for proposed changes, and reorganized settings by moving the AI Edit and Keytrigger toggles to the main Settings window.
*   **Mobile & Bug Fixes:** The Enter key on mobile keyboards now correctly inserts line breaks instead of sending messages. Fixed mobile UI headers, resolved user message duplication bugs, and redesigned system message outputs.
*   *Note: The default Lorebook AI Edit prompt has been updated. Please reset your prompt to default in the settings to ensure compatibility!*

### V2.3.0
*   **Stream Support:** Added streaming support so you can see generations in real-time.
*   **Reasoning Blocks:** Added native display support for Reasoning blocks.
*   **Regex Support:** Clean up formatting and fluff from chat messages included in the context using regex.
*   **Preset Customization:** Added the ability to modify QuickPrompts and SystemPrompts (SystemPrompts are now handled via session overrides).
*   **Favorite Messages:** You can now mark specific messages as Favorites.
*   **In-App Changelog:** A new window to easily keep track of updates and features directly within the UI.
*   Improved and fixed the default prompt used for Lorebook editing.
*   Fixed a bug where Lorebook entries would incorrectly remain in the context after being disconnected from the chat or character.
*   Fixed message numbering in the Chat Context Picker (now 0 to N) to properly match ST's native numbering.

###  V2.0.0: Massive Update
The **V2.0.0** update is now live. While this update heavily improves how Copilot handles your lore and context, it also brings a massive wave of highly requested QoL improvements.

**Major Features**
- **Messages Payload:** Handpick specific messages from the chat history and feed them directly to the AI.
- **Quick Prompts:** Fully customizable prompt buttons with emoji icons.
- **Ghost Mode:** Copilot can now become semi-transparent and completely click-through.
- **Expanded Context Awareness:** Context now includes the *Character's Note* and *Example of Dialogue*, and respects *Character Settings Overrides*.
- **Temporary Sessions:** Create sessions that automatically delete themselves when you switch.

**UI & Polish**
- **Save Without Generating:** Edit a user message and "Save" without forcing a regeneration.
- **Mobile Improvements:** Responsive window resizing tailored for mobile devices.
- **Usage Stats:** A new interactive Statistics window.
- **HTML & Formatting:** Added HTML support, and introduced clean connecting lines for bulleted lists.
- The Floating Icon dynamically adapts to your UI theme.
- Dismiss System Notifications after handling proposed Lorebook changes.

**Bug Fixes**
- Reworked text formatting (especially nested bulleted lists).
- Fixed a logic bug where dismissed Lorebook proposals would incorrectly append to the end of the chat.
- Fixed dialog windows disappearing if the mouse was released outside the window.
- Fixed the floating icon randomly disappearing on mobile.

### V1.9.0
*   **Integrated Settings Window:** Dedicated settings UI for seamless adjustments.
*   **Session-Specific Configuration:** Override global settings for individual sessions.
*   **Dynamic Context Scaling:** The CTX slider dynamically adjusts its range based on chat length.
*   **Advanced In-Chat Search:** Quickly locate specific information (`Ctrl + F`).
*   **Theme Portability:** Import and Export custom themes as JSON.
*   **New Theme:** Added the "Dark Sky" preset.

### V1.7.2
*   **Comfortable Color Picker:** Choose colors natively without leaving the app.
*   **Default Colors:** Individually reset specific colors to the original theme defaults.
*   **Resizable edit window:** You can now manually resize the "content" window in the Lorebook Manager.
*   Fixed mobile lorebook manager scaling.

### V1.7.1
*   **Expandable Entry Descriptions:** Click to expand chat entry descriptions.
*   **Data Protection:** Unsaved changes warnings when switching profiles.
*   **Lorebook Dropdowns:** Individual Lorebook selection dropdowns for each entry proposal.
*   **New Macro:** Added `{{active_lorebooks}}` support.
*   Context tracks when you accept/reject entries.

### V1.7.0
*   **The AI Lorebook Management (AI-Edit):** Copilot AI now actively assists in world-building.
*   **Interactive Proposals:** AI generates Proposal Cards to review, edit, or reject changes via a Diff View modal.
*   **Lorebook Manager UI:** Manual overrides, Auto-Keywords, and Active Indicators.
*   **String Trimming:** Automatically remove specific tags (like `<think>` blocks) from AI responses.
*   **Persistent Icon:** Keep the floating dock icon visible at all times.

</details>
</details>

---
*Built with ❤️ for the SillyTavern community by Quren.*

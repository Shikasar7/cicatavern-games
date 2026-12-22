# CicaTavern Games for SillyTavern

[简体中文](README.md) · **English** · [52-second gameplay video](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/CicaTavern-Gameplay.mp4) · [Quick start](#install-the-extension-then-import-a-card) · [Release notes](https://github.com/Shikasar7/cicatavern-games/releases/tag/v0.3.0)

Fight alongside a pet, investigate a sealed letter in a martial arts story, or run a roadside inn. **One extension, different games.** Card creators can combine combat, progression, stories and management or use them separately. Ordinary chat cards stay unchanged.

[![Three cards showing turn-based combat, pet training, story progression and inn management](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-overview.jpg)](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/CicaTavern-Gameplay.mp4)

The extension applies the card’s rules, resolves checks and battles, and passes the outcome to your configured model for narration. Progress follows chat messages and the active swipe. No separate CicaTavern app or server plugin is required.

**Simplified Chinese UI · Single-character chats · Tested on ST 1.18.0 and 1.19.1.** This guide includes Chinese button labels. The example cards and art packs are not included. The demo uses simulated replies to trigger fights; the extension runs the battles and calculates the results.

## Explore the game panels

### 法兰克魔纹录 — Turn-based battles and pets

A silver-feathered eagle swoops down. Your shadow leopard fights alongside you. Pick attacks, skills, items or defense each turn, or switch to auto. After the fight, check rounds, remaining HP and experience. Some battles offer a chance to recruit an opponent, but a win does not guarantee capture.

Open **契约晶板** to arrange your active party, reserves and boarded pets. Inspect a pet’s stats, aptitude, skills, bond and evolution requirements. Browse the bestiary by region or check elemental matchups.

[![Battle commands, a skill cut-in and the results screen](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-combat.jpg)](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-combat.jpg)

<details>
<summary>See the party, pet profile and bestiary</summary>

![Three pet management panels](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-pets.jpg)

</details>

### 红尘剑心录 — Characters, quests and branching stories

Meet Shuanghua at the start of a fifteen-act adventure. The stage shows animated portraits and locations. The story panel tracks objectives and lets you pause, change the pace or jump to an act. Check your journal for clues about a sealed letter, inspect your map and inventory, then face a canal thug in a martial arts battle. Cards can also call for dice checks.

Your character sheet shows HP, internal energy, level and techniques. Party, progression and achievements depend on the card. **Equipment slots require a card with gear configured.** The equipment example below comes from a separate sample card, 月下行舟.

[![Portrait stage, act list, quest log and map](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-story.jpg)](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-story.jpg)

<details>
<summary>See character stats, inventory and gear slots</summary>

![Character, inventory and equipment panels](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-character.jpg)

</details>

### 红尘客栈 — Inn management and relationships

Assign kitchen staff, check stock and open a guest profile to discover their skills and tastes. At closing time the extension balances the books and sends the events of the day to your model. Management is optional: a combat card does not need an inn.

[Board and guest profiles](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/games-management.jpg) · [Bundle import and inn demo](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.2.5/CicaTavern-Games-0.2.5.mp4)

## Install the extension, then import a card

1. **Install** via SillyTavern → Extensions → Install extension. Paste the repository URL below and reload SillyTavern.

   ```text
   https://github.com/Shikasar7/cicatavern-games
   ```

   Alternatively, **unzip the [extension installer](https://github.com/Shikasar7/cicatavern-games/releases/download/v0.3.0/cicatavern-games-0.3.0.zip)** into your user's `extensions/` directory. With the default paths, check for `data/default-user/extensions/cicatavern-games/manifest.json` directly inside the extension folder. Do not install both ways.
2. **Got a PNG?** Follow the [single PNG instructions](#download-artwork-from-a-single-png). **Got a card ZIP?** Leave it compressed. Use the wand beside the message box → **导入 CicaTavern 整合包** (Import bundle), also available in extension settings. Confirm the card name and asset count, then choose **导入角色卡与配图** (Import card and art) → **打开角色卡** (Open card). Follow the author's instructions for lorebook and regex prompts. Finish those prompts before continuing. Enable scripts only if you trust them.
3. If exactly one installed card has the same name, the default is to add art **without changing the card**. Choose a new card to import revised rules. With multiple matches, the default is a new card; choose a file name to target an existing one. You can also import individual PNG or JSON cards using SillyTavern's normal import. Compatible cards can fetch art separately.
4. Connect your chat model. Above the message box, choose **打开盘面** (Open board) for management or **游戏菜单** (Game menu) for other games. On mixed cards, open the board and use the top bar to switch between views.

The extension itself does not require Tavern Helper or MVU. Individual cards may depend on them. With both present, the extension synchronizes variables on the user message and picks up external MVU changes on the next turn.

## Download artwork from a single PNG

**New game:** Import the creator’s PNG in SillyTavern’s character manager. Open the card, and the extension asks once whether to download its art now. Choose **下载静图** (Still images) or **含动态 CG** (Include video CGs), then review the host and size before it starts. **以后再说** (Later) contacts nothing. You can start the download at any time from **游戏设置 → 图片与立绘 → 下载或更新配图** (Game settings → Art and portraits → Download or update art). Tick **同时下载动态 CG** there to include video CGs. You can add videos later without downloading the images again. The button only appears on cards with a media URL and artwork mappings. ZIP bundles still work.

**Already playing from a ZIP?** Back up the character and chats first, especially any edits to the card text or settings. On the original character, use **替换角色** (Replace character) to select the updated PNG, then update the art as above. This replaces the card content. Keep the original character filename so the existing chats and art directory stay linked. **Do not delete the art or character, or create a second card with the same name.** The first migration checks existing files, reuses unchanged art and favors keeping custom or unrecognized artwork from the old bundle.

Open ST via localhost, 127.0.0.1 or HTTPS. The browser contacts the creator’s HTTPS host only after you approve the first prompt. The second shows the version and download size. Only use sources you trust. With a remote ST server, reading existing art and uploading new files also use bandwidth. Select download again to resume. The new set becomes active only after verification succeeds. Switching to stills keeps downloaded videos. **删除这张卡的图** removes the extension’s art for this card, including ZIP imports, but not chats.

**Faster downloads in 0.2.9**　The extension adjusts concurrency automatically. When a creator provides bundles, the first install combines requests. Updates fetch only changed or missing files. If mirrors are available, review the listed hosts before approving. The extension selects routes based on actual transfer speeds and errors. The original host still serves the manifest.

To resume, reopen the same ST address in the same browser and select **下载或更新配图** again. Files and bundles of at least 1 MiB can resume from a saved checkpoint. Clearing site data, disabling IndexedDB, or using a host without Range support may restart an unfinished file.

## Updating the extension

If you installed from the repository URL, the extension checks for a new version the first time you open SillyTavern each day. When there is one, it asks once: **更新** (Update) downloads it and reloads the page. Tick **以后自动更新** (Update automatically from now on) to skip the question. It never reloads over an unsent draft or a running reply; it leaves a notice to click instead. You can also open the extensions panel and use **检查更新** (Check for updates) or **自动更新** (Automatic updates) on the CicaTavern 游戏 row.

Your SillyTavern server contacts GitHub for this. No chat or character content is sent. Only the extension itself changes; chats, saves and art stay as they are.

**Coming from an earlier version, update by hand once:** open Extensions → Manage extensions, select the update button next to CicaTavern 游戏, then reload. If it fails, the extension's files were probably edited: delete it and install again from the repository URL. Copies installed from a ZIP have no update source and need the same one-time reinstall. A copy installed for all users can only be updated by an admin.

## New in 0.3.0

**One-click and automatic updates**　See "Updating the extension" above.

**Opening page**　Cards that have one now show it when you first open a new chat: pick the opening, how the player looks, and any starting choices the card offers. Until you send your first message, **选开场** (Choose opening) above the message box brings it back. It works without downloaded art.

**Tour for each card**　Management cards show a short tour the first time you open the board on day one, once per card. Close the board halfway and it comes back next time. Select **怎么玩** (How to play) on the board to see it again.

**Artwork prompt**　The first time you open a card imported from a single PNG, the extension asks whether to download its art. It asks once per card, and not for cards that already have art.

## New in 0.2.10

**Pact resonance**　On progression cards with pet resonance configured, open 游戏设置 → 契约共鸣（仅这张卡） (Game settings → Pact resonance, this card only). It follows the creator's setting at first and stays off when the creator sets nothing. Once a pet meets its evolution and bond requirements, finish its practice in the companion book. In battle you choose when to resonate, once per battle for the whole party; auto battle never uses it. Turning it off keeps skills and the album. Finish any battle or pending practice before switching.

**Romance**　Inn romance works as in CicaTavern 3.2.2. When affection is high enough, select 表明心意 (Confess) under 伙计 (Staff). If you never said it, an eligible companion gets one last chance before the final closing, and your choice is settled with that closing. One person per run, or nobody.

**Shared rules**　Management, battle and story rules match CicaTavern 3.2.2: cards can allow capturing named bosses, party records are kept separately, and a changed crop order takes effect after the current harvest.

## Play a turn

- **Management.** Select a location to assign staff, check stock, recruit and resolve events. **打烊** (Close for the day) submits your actions. Any text in the message box becomes your line; if empty, a line is generated for you. Folding the board keeps your pending actions. The bar shows your balance and the day. Use the sliders to adjust automatic bills or disable the game for this card. Re-enable it in extension settings.
- **Retrying.** If generation fails, leave the input empty and choose **再试一次** (Retry) or **重新生成** (Regenerate). Do not send the same text again. Rolling back deletes the player messages listed for that turn. Recognized opening variables are folded visually under **开场变量**; expanding them does not edit your chat.
- **Character and party.** Open **角色** (Character) to see stats and, on compatible cards, equipment slots. Manage companion gear under party. Inventory, quests, growth, maps, achievements and pet collection appear only where supported. The card may rename its pet journal. Pending edits can be undone individually before your next message.
- **Stories.** A default story starts automatically. Otherwise use **继续剧本** (Continue story). Pause, adjust pacing or open **跳转幕次** (Jump to act). The list may contain spoilers. Switching stories starts the selected one from its beginning. Progress uses response markers and actual combat or check results. There is no extra model call to judge a missing marker.
- **Stage.** Use **沉浸阅读** (Immersive reading) to hide the menu and **显示菜单** or Esc to restore it. Use the arrows to page through recent replies. The two built-in backgrounds work offline and are remembered per card. Imported portraits can follow dialogue or a selected character, with scenes matched by location. Combat and management art appears in those modules rather than in the general gallery.
- **Combat.** When a story pauses for a check or battle, use **掷骰检定** or **开始战斗**. You can also take on bounties or spar when eligible. Choose commands each round or use **自动** (Auto). After winning, try recruiting if offered, then choose **继续** (Continue). Recruiting can fail. **Do not refresh during battle:** unsubmitted actions exist only on the current page. Review unlocked endings under **结局图鉴** in the ledger.

## Artwork and animation

The full importer reads a v1 `cicatavern-pack.json` at the ZIP root and its referenced `card.png` or `card.json`. New cards receive the manifest's rules and management configuration, retaining embedded stories and lorebooks. Scenes, portraits, expressions, layers, styles and CGs are linked by the manifest. See **角色画册** (Character album) for covers, references, outfits and other extras. Preserved regex, style and read-aloud settings do not enable scripts or override global settings. Loose images and nested ZIPs are not supported.

For selective imports use **图包与设置** (Art and settings). Management cards initially select UI art, avatars and battle art; other cards default to all categories. Select portraits, then **静态立绘 + 动态效果 + 场景** to include static portraits, motion and scenes **in one pass**. Avatars and CGs have separate checkboxes. Use **导入 / 续传** to start or resume. When browser hashing is available, the importer skips files with matching recorded hashes and detects changes even if file sizes match. Closing settings stops further uploads.

Click a guest's avatar or open the stage or album to view animated portraits. Only characters with motion assets move. Without WebGL, layered art falls back to a subtle breathing effect; reduced motion uses still images. Open an unlocked video CG to play it muted on a loop. Thumbnails are previews.

Art is stored in the SillyTavern user's images directory. The index and ending collection live in extension settings. To reclaim storage before uninstalling, use **删除这张卡的图** (Delete this card's artwork). Large imports and saves have not been validated on physical phones.

## Continue a CicaTavern save

Open the same card and version, click the sliders above the message box → **迁移存档** (Migrate save). Check the title, then **导入为新聊天** (Import as new chat). This leaves the original chat intact. Keep the original export.

- **Conversation bundle** (`.tavernchat`, v1): select a branch to import as its own chat, not a swipe. Visible messages, included images, variables, management snapshots, character sheets and story progress carry over. Hidden and deleted turns, model settings, private prompts, plugins and script runtimes do not.
- **Story save** (`agent-tavern-story` v1 JSON): includes a recap, recent dialogue and the last snapshot. Deleting messages cannot restore earlier management states the file never contained.
- **Ending collections:** merge `sim-endings.json` and `plot-endings.json` separately. Existing entries are preserved. Check the active card first: these files do not identify it.

Limits: 128 MiB for the conversation header or story JSON, 64 MiB per chat image. Oversized input is rejected rather than truncated. Regenerating old battles and synchronizing third-party variables after migration have not been fully tested.

## Upgrades, older cards and privacy

Back up entire chats and user settings before upgrading. Close open tabs, update the extension or replace the old folder, then reload. Do not keep two copies installed. To uninstall, remove the folder and reload. Message text stays intact. Game state follows messages and swipes in `extra.cica`; drafts and the random seed live in chat metadata under `cica`. Do not edit these fields by hand.

If a legacy card uses the Tavern Helper game script, use **one system per playthrough**. The extension defers to the old script. To switch, back up first, disable only that game script, reload, start a new chat and import the original bundle. Legacy `ctg` saves are not converted. Keep old chats with their original script. Version 0.1.x management saves still use the same fields.

The extension starts at the current reply in an existing chat and does not replay earlier turns. It does not include the full CicaTavern visual novel mode, voice tools, music library, editors or server-side recalculation. Game summaries use context. SillyTavern rewrites the whole chat when saving, so large files may be slow. Messages, character details and game information can reach your configured model. When reporting an issue, include versions, generation mode, reproduction steps and redacted screenshots, never keys or private chats.

## Build and license

See the [card creator guide](CREATORS.en.md). In `source/`, use Node.js 24 and run `npm ci` followed by `npm run verify`. This rebuilds into `source/dist-st/cicatavern-games/` and compares the installation files with the repository root. To build without comparing, use `npm run build`.

[AGPL-3.0-only](LICENSE) · [Credits and third-party notices](NOTICE.md). Include corresponding source when distributing modifications.

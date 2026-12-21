# One card bundle for CicaTavern and SillyTavern

[简体中文](CREATORS.md) · **English** · [Player guide](README.en.md)

## Pact resonance (0.2.10)

Both apps read the same `data.extensions.cicatavern.game` rules on the card. With full battles, progression on and at least one usable pet, `resonanceEnabled: true` turns resonance on the first time the card loads. Leave it out or set it to false to keep it off by default. The switch alone does not create pets or grant skills.

Key `resonances` by a companion name or the name of a capturable enemy. The matching `forms` entry must include an evolved form. Each entry needs `name`, `effect` and `lesson`. Effects are chase, armour, echo or dive (follow-up attack, armour, healing and dive). Dive also needs `partner` and the matching variable `path`. Practice questions take prompt, choices and a zero-based answer. Supply illustrations by skill name. Merge a snippet like this into your existing game settings:

```json
{
  "level": "full", "growth": {"level":"rich","raise":true},
  "companions": {"狼": {}},
  "forms": {"狼":[{"name":"狼"},{"name":"白狼","at":{"level":2}}]},
  "resonanceEnabled": true,
  "resonances": {"狼":{"name":"长歌","effect":"echo","detail":"回合结束时为全队回复生命。",
    "lesson":[{"prompt":"狼在等你的信号。","choices":["回应长歌","走开"],"answer":0}]}}
}
```

## Package the card

Export the original ZIP from CicaTavern. Keep `cicatavern-pack.json` at the root with `format: cicatavern-card-pack`, `version: 1` and a `card` entry pointing to `card.png` or `card.json`. New cards inherit the manifest's rules and management data. Embed lorebooks and stories in the card itself. Match the manifest name to the card name so players can add art later. Adding art does not replace an installed card's rules.

You can also offer a standalone PNG or JSON for text-only play. Do not embed the extension, upload scripts, keys or local paths in the card. Players import their own artwork. The extension contains no character-specific art packs.

Keep `data.extensions.cicatavern` and combine these fields as needed:

- `sim`: set `level` to `on` for management.
- `game`: set `level` to `full` for full combat. Management is optional.
- `plots`: a story array. Set `default_plot` to a story ID for automatic start. Otherwise the player starts manually. Assign stable, unique IDs to stories, scenes and objectives. Do not renumber them between releases. The extension follows CicaTavern's scene, objective, exit and side-story rules and uses the current turn's state, battles and checks.

Remove the legacy CicaTavern game runtime from the ST extension edition, not the card's own status bar or variable scripts. Label editions, required dependencies and art versions clearly. Test a single-character chat without additional scripts first, then add the status bar and variables.

## Minimal test card

Save this example as UTF-8 JSON and import it through SillyTavern's character manager. It uses the built-in farm template. Start without variable scripts, leave the input empty and select **打烊** (Close for the day). Verify the day, balance, previous swipe and state after reloading.

```json
{
  "spec": "chara_card_v2",
  "spec_version": "2.0",
  "data": {
    "name": "雨后小农场",
    "description": "你负责叙述一座小农场的日常，根据当日纪要写人物和场景，不复述账本。",
    "personality": "",
    "scenario": "",
    "first_mes": "雨刚停。{{user}}，今天从哪块田开始？",
    "alternate_greetings": [],
    "mes_example": "",
    "extensions": {
      "cicatavern": {
        "sim": {
          "level": "on",
          "archetype": "farm",
          "startFunds": 500
        }
      }
    }
  }
}
```

## Turns, state and assets

- Keep accounting in `sim`, not in the model. Avoid running end-of-day logic from another script. The player's SillyTavern sends generation requests. Ordinary messages can submit pending actions. Multiple player messages following one reply count as one turn.
- Provide initial values through embedded `[InitVar]` lorebook entries, including disabled entries. A valid opening `<initvar>` YAML object replaces the base values, so include all required fields in each greeting. Map paths with `bindings.money`, `bindings.day` and `bindings.bonds`. Account for `moneyScale`. Test switching between greetings.
- Model replies may include supported markers such as `【经营|口碑|+2】`. Narrate consequences rather than repeating the report. Editing old messages does not recalculate the ledger. Text checks cannot distinguish swipes that differ only in third-party extension data.
- Match enemy, skill and companion names to the management configuration. Put markers such as `【战斗|山贼:普通】` or `【检定|灵巧|DC12】` at the end of a reply. Do not narrate rewards before combat resolves. Bounties and sparring require the card's conditions to be met. Recruitment depends on the rules, party and check result.
- Match manifest names exactly: `头像·人物名` for portraits, `事件·标题` for events, `经营结局·结局名` or `经营满好感·人物名` for management CGs. Gender suffixes are supported. Link sprites through the roster and main sprite files. Motion mode reads expressions, live layers and scenes.
- Explain optional dependencies, embedded lorebook and regex prompts, and the purpose and origin of any scripts. The extension will not enable scripts for the player.

## Before sharing

- [ ] Back up chats and test every greeting in a new chat. Check that switching clears old drafts.
- [ ] Check day and balance after closing, regenerating, swiping back and forth, branching and deleting messages.
- [ ] Retry a failed turn with empty input. Check for duplicate messages or charges.
- [ ] Test both sides of a turn with MVU, and a fresh start without it.
- [ ] Test with and without art. Check portraits, goods, backgrounds, collections and large packs on phones in both orientations.
- [ ] Test wins, losses, recruitment, checks and regeneration. Ensure status scripts do not award rewards twice.
- [ ] Disable the extension and confirm that chats remain readable. Remove test chats, personal settings and unlicensed assets before distributing.

## Distribute a single PNG with downloadable art

Keep the game, management and story rules in the PNG. In `data.extensions.cicatavern`, set `asset_manifest_url` to a stable HTTPS manifest URL. Set `asset_bindings.version` to 1 and include the bundle’s mappings for `roster`, `sprites`, `scenes`, `images`, `foes`, `skills` and `cgs` as applicable. Adding a URL alone does not turn an ordinary card into a game.

The manifest’s `version` must be 1–48 ASCII letters, digits, underscores, dots or hyphens. Put images in `files` and optional MP4s under `cgs/` in `videoFiles`. Each entry needs the original relative path including extension (`name`), absolute HTTPS URL on the manifest’s origin (`url`), `format` (png, jpg, webp or mp4), byte count (`size`) and lowercase hexadecimal `sha256`. Provide a still fallback in each video group. For art updates, keep names stable and upload the files before replacing the manifest. Reissue the PNG when rules, filenames or character mappings change.

Allow cross-origin GET from the ST page without cookies. No client upload permission is needed on the media host. Treat URLs as public and never embed keys. Test stills, video, pause and resume, and reopening offline.

For migration from ZIP bundles, use `asset_bindings.originals` to map each current relative path to the original SHA-256 hash or an array of known original hashes. Use `previousNames` to map each current path to an array of older paths for the same artwork. Match by character, image name, expression or CG group at packaging time. Omit uncertain matches. Keep these hashes and aliases in the PNG, not in the mutable server manifest.

## Optional bundles, checkpoints and mirrors

In 0.2.9 you can add a top-level `transfer` object with numeric `version` set to 1. Keep the original `files`, `videoFiles` and PNG manifest URL. Older clients and incremental updates still need the individual files.

Each entry in `transfer.bundles` contains a same-origin HTTPS `url`, the bundle's lowercase `sha256`, and `members`, an ordered array of 2–512 distinct file hashes. Concatenate the original media bytes in that order, with no header, and name the result `<sha256>.bin`. Limit each bundle to 12 MiB. Keep images separate from videos and list each hash in at most one bundle. The client uses a bundle only when all members are missing. It checks the bundle, splits by the declared file sizes and verifies each file. If a bundle fails, the client tries individual files.

`transfer.mirrors` accepts up to three HTTPS origins such as `["https://cdn.example.com"]`, without a trailing slash. Serve identical public hash-named objects at identical paths. Allow cross-origin GET and single byte ranges, and expose Content-Range. The extension lists the hosts before downloading and never forwards query strings to mirrors. The manifest stays on the primary origin.

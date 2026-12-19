# One card bundle for CicaTavern and SillyTavern

[简体中文](CREATORS.md) · **English** · [Player guide](README.en.md)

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

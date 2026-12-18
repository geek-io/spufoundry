import { SPU, SYSTEM_ID } from "./config.mjs";
import { CharacterData, AntagonistData } from "./data/actor.mjs";
import * as itemData from "./data/item.mjs";
import { SPUActor, SPUItem } from "./documents.mjs";
import { registerDice, rollAction, resolveRoll, setupRollCards } from "./dice.mjs";
import { CharacterSheet, AntagonistSheet } from "./sheets/actor-sheet.mjs";
import { SPUItemSheet } from "./sheets/item-sheet.mjs";
import { SPUImporter, addImporterButton } from "./importer/app.mjs";
import { SPUCompendiumBrowser, addBrowserButton, setupBrowser } from "./compendium-browser.mjs";
import { SPUAntagonistBuilder, addBuilderButton } from "./antagonist-builder.mjs";
import { SPUCharacterBuilder, addCharacterBuilderButton, setupCharacterBuilder } from "./character-builder/app.mjs";
import { TechniqueData, SpellData, AtGCharacterSheet } from "./games/atg.mjs";
import { Momentum, registerMomentum, setupMomentum } from "./momentum.mjs";
import { registerKaos } from "./kaos.mjs";
import { setupSettingsHeadings } from "./settings-headings.mjs";
import { CurseborneCharacterSheet } from "./games/curseborne.mjs";
import { TWBCharacterSheet } from "./games/twb.mjs";
import { SettlementData, SettlementSheet, setupTWB } from "./games/settlement.mjs";
import { RigData, RigSheet, SteamWarsCharacterSheet } from "./games/steamwars.mjs";
import { JadestormCharacterSheet } from "./games/jadestorm.mjs";
import { MonsterKingdomsCharacterSheet } from "./games/monsterkingdoms.mjs";

Hooks.once("init", () => {
  CONFIG.SPU = SPU;
  game.spu = { config: SPU, rollAction, resolveRoll, importer: () => SPUImporter.open(), browser: () => SPUCompendiumBrowser.open(), antagonistBuilder: actor => SPUAntagonistBuilder.open(actor),
    characterBuilder: options => SPUCharacterBuilder.open(options), momentum: Momentum };
  registerMomentum();

  // The game new characters are made for. Characters of other games can still be added to the same world.
  game.settings.register(SYSTEM_ID, "gameLine", {
    name: "SPU.Settings.gameLine.name",
    hint: "SPU.Settings.gameLine.hint",
    scope: "world",
    config: true,
    type: String,
    choices: Object.fromEntries(Object.entries(SPU.games).map(([k, g]) => [k, g.label])),
    default: "core"
  });

  // At the Gates: techniques only from the Arts a character's Paths teach, spells only from her Pillars.
  game.settings.register(SYSTEM_ID, "atgLimits", {
    name: "SPU.Settings.atgLimits.name", hint: "SPU.Settings.atgLimits.hint",
    scope: "world", config: true, type: Boolean, default: true
  });

  // Shared parts of the sheet templates.
  foundry.applications.handlebars.loadTemplates({
    spuItemDesc: `systems/${SYSTEM_ID}/templates/parts/item-desc.hbs`,
    spuLineGenerators: `systems/${SYSTEM_ID}/templates/lines/generators.hbs`,
    spuLineMagic: `systems/${SYSTEM_ID}/templates/lines/magic-row.hbs`,
    spuCharacterBuilderSheet: `systems/${SYSTEM_ID}/templates/apps/character-builder-sheet.hbs`,
    spuCharacterBuilderTags: `systems/${SYSTEM_ID}/templates/apps/character-builder-tags.hbs`
  });

  // The World Below: the Kaos level of the place the party is in, set from the scene controls.
  registerKaos();
  // A heading over each game's own settings.
  setupSettingsHeadings();

  CONFIG.Actor.documentClass = SPUActor;
  CONFIG.Item.documentClass = SPUItem;
  CONFIG.Actor.dataModels = { character: CharacterData, antagonist: AntagonistData, settlement: SettlementData, rig: RigData };
  CONFIG.Item.dataModels = {
    path: itemData.PathData,
    edge: itemData.EdgeData,
    power: itemData.PowerData,
    trick: itemData.TrickData,
    equipment: itemData.EquipmentData,
    quality: itemData.QualityData,
    statusEffect: itemData.StatusEffectData,
    areaEffect: itemData.AreaEffectData,
    tag: itemData.TagData,
    rule: itemData.RuleData,
    technique: TechniqueData,
    spell: SpellData
  };
  CONFIG.Actor.trackableAttributes = {
    character: { bar: ["injuries", "armor"], value: ["defense.value", "integrity.value", "initiative.value"] },
    antagonist: { bar: ["injuries", "armor"], value: ["defense.value", "integrity.value", "initiative.value"] },
    rig: { bar: ["ruin", "armor"], value: ["defense.value", "steam.dice", "initiative.value"] }
  };

  // Initiative: roll the Initiative pool and count hits (Core Manual p.38).
  registerDice();
  CONFIG.Combat.initiative = { formula: "(@initiative.value)d10spu", decimals: 0 };

  const { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, CharacterSheet, {
    types: ["character"], makeDefault: true, label: "SPU.Sheet.character"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, AtGCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.atgCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, CurseborneCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.curseborneCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, SettlementSheet, {
    types: ["settlement"], makeDefault: true, label: "SPU.Sheet.settlement"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, TWBCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.twbCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, SteamWarsCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.swCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, JadestormCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.jadestormCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, MonsterKingdomsCharacterSheet, {
    types: ["character"], makeDefault: false, label: "SPU.Sheet.mkCharacter"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, RigSheet, {
    types: ["rig"], makeDefault: true, label: "SPU.Sheet.rig"
  });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, AntagonistSheet, {
    types: ["antagonist"], makeDefault: true, label: "SPU.Sheet.antagonist"
  });
  DocumentSheetConfig.registerSheet(Item, SYSTEM_ID, SPUItemSheet, {
    makeDefault: true, label: "SPU.Sheet.item"
  });
});

Hooks.once("ready", setupMomentum);
Hooks.once("ready", setupRollCards);
Hooks.once("ready", setupTWB);

// The importer opens from a button at the top of the Items, Actors and Compendium Packs sidebars (GM only).
for ( const hook of ["renderItemDirectory", "renderActorDirectory", "renderCompendiumDirectory"] ) Hooks.on(hook, addImporterButton);
// The Compendium Browser opens from the Compendium Packs sidebar, for everyone.
Hooks.on("renderCompendiumDirectory", addBrowserButton);
// The Antagonist Builder opens from the Actors sidebar, for the Storyguide.
Hooks.on("renderActorDirectory", addBuilderButton);
Hooks.once("ready", setupBrowser);
// The Character Builder opens from the Actors sidebar, for everyone; its chat cards carry the draft and its approval.
Hooks.on("renderActorDirectory", addCharacterBuilderButton);
Hooks.once("init", setupCharacterBuilder);

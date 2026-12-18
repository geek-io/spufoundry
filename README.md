# Storypath Ultra for Foundry VTT

A united Foundry VTT v14 game system for *Storypath Ultra*. It starts from the **Storypath Ultra Core Manual** and adds the individual Storypath Ultra games on top of it, each with its own sheet. **At the Gates**, **Curseborne** and **The World Below** are in, and **Trinity Continuum: Steam Wars**, **Jadestorm** and **Monster Kingdoms** are in from their draft manuscripts. Games can be played on their own or together in one world.

- System by: Geek IO Dev Team

[Official Geek IO Discord Link](https://www.geek-io.net/discord)  

All my work is always free, but a little bit of help is always appreciated!  
<a href="https://patreon.com/geekioshow"><img src="assets/Patreon-Logo.png" alt="All my work is always free, but a little bit of help is always appreciated" width="240"></a>

# Credits and licenses

- **System code** is under the MIT License (`LICENSE`).
- **Storypath Ultra**, **At the Gates**, **Curseborne**, **The World Below**, **Trinity Continuum: Steam Wars**, **Jadestorm**, **Monster Kingdoms** and the artwork in `assets/book` (the die symbol, the Storypath Ultra emblem and the six game logos) are © Onyx Path Publishing and are not covered by the MIT License.
- **[RPG-Awesome](https://github.com/nagoshiashumari/Rpg-Awesome)** by Daniela Howe and Ivan Montiel, under the BSD 2-Clause "Simplified" License (`LICENSES/BSD-2-Clause-RPG-Awesome.md`). Its README also offers the font under the SIL OFL 1.1 (`LICENSES/OFL-1.1.txt`) and the CSS under the MIT License.
- **[Game-icons.net](https://game-icons.net/)** icons by Lorc and Delapouite, under the Creative Commons Attribution 3.0 license (`LICENSES/CC-BY-3.0.txt`). Each icon and its author is listed in [assets/icons/ATTRIBUTION.md](assets/icons/ATTRIBUTION.md).
- **[PDF.js](https://mozilla.github.io/pdf.js/)** 6.4.299 by Mozilla, under the Apache License 2.0 (`LICENSES/Apache-2.0-PDFjs.txt`). It is the unchanged release build, in `vendor/pdfjs`, and reads PDFs for the importer.

# v 0.1.34

**Character Builder: every game looks like itself**

Until now the builder used one title font and one text font for every game, and Steam Wars, Jadestorm and Monster Kingdoms differed only by an accent colour. Each game now has its own typefaces, its own full palette and its own shapes, chosen to follow that game's logo and book.

- **At the Gates.** Carved capitals (Cinzel) over a bookish serif (Alegreya); violet with a soft glow; rounded, double-ruled frames.
- **Curseborne.** Tall poster capitals (Oswald) over a plain grotesque (Barlow); ash and dried blood; square corners and a heavy red rule down the side.
- **The World Below.** Hand-lettered titles like the logo's (Amatic SC) over a humanist sans (Alegreya Sans); lantern green; dashed, hand-drawn edges.
- **Steam Wars.** Show-poster titles (Rye) over a sturdy slab (Bitter); leather brown and brass; riveted double frames.
- **Jadestorm.** Angular titles (Oxanium) over a geometric sans (Exo 2); deep teal and jade; corners cut off instead of rounded.
- **Monster Kingdoms.** Blackletter titles like the logo's (Grenze Gotisch) over an old-style serif (Crimson Pro); oxblood and bone with the sheet's purple.
- **Core** keeps Foundry's own type and the blue and gold it had.
- The window's title bar and the card that opens when you hover over an entry follow the game too. The green, orange and red of a budget mean the same in every game.
- The twelve typefaces are in `assets/fonts` (Latin, WOFF2, about 680 KB together). All are under the SIL Open Font License; `assets/fonts/LICENSE.txt` names each and its authors. They are loaded only when a builder of that game is open.
- Character sheets are unchanged.

# v 0.1.33

- **Each game's logo stands behind its Character Builder.** The logo of the game chosen in step 0 (the same art its character sheets carry) is set large and faint behind the steps. It stays put while the steps scroll, takes no clicks, and is dim enough that the text over it reads as before. Core shows the Storypath Ultra mark.

# v 0.1.32

- **The Character Builder wears the colours of the game.** Choosing a game in step 0 changes the builder to that game's colour scheme, the same one its character sheets use: violet for At the Gates, ash and red for Curseborne (with its title font), deep green for The World Below, and the accent colour of Steam Wars, Jadestorm and Monster Kingdoms. Titles, the current step, the chosen Path, borders and the card that opens when you hover over an entry all follow it. Core keeps the blue and gold it had.

# v 0.1.31

**Importer: read a book that is not one of the rulebooks**

A supplement or a draft manuscript is read by the shape of what it prints, since the importer has no list of its pages. This version teaches that reader what the Delver's Guide draft showed it was missing. Nothing changes for the rulebooks the importer knows page by page: the Core Manual, At the Gates, Curseborne, The World Below and Jadestorm import exactly as they did.

- **Titles now have sizes.** The PDF reader used to mark every line of larger type as a title, all alike. It now says how large each one is set, from the largest type in the book down, so the importer can tell a section from the parts under it. Text files and pasted text mark titles with one to nine `#`; a single `#` still works.
- **A Path is named after its own title.** The Skills and Attributes of a Dialectic or a Calling are printed under the last part of its write-up, so the Draconal was imported as "Synthesis" and the Gem Master as "See It Shine". The Path is now named after the title all its parts stand under, and its description holds the whole write-up with each part's title in bold. Paths under "Dialectics" are filed as Dialectic, under "Callings" as Calling.
- **The World Below: Communities, Settlements and Dogmas are Paths.** A title of the form "Community: …", "Settlement: …", "Dogma: …", "Ancestry: …" or "Guild: …" is a Dawn Path of that kind, with its Skills where it has them (a Dogma has none) and its story hooks kept in its description. They used to be journal pages.
- **Syntheses stay Syntheses.** A stray line of a table ended the list early, so every Synthesis was imported as a plain Edge. A list whose entries are each rated in dots is now ended only by a title set as large as its own. Theses and Syntheses are imported as such, each with its prerequisites, and the prerequisites link to the new Paths.
- **Antagonists.**
  - A name printed in ordinary type on the line above a stat block ("Summoned Snake", then "Template: Pest") names that block. The snake a Thesis summons is its own antagonist, and the Thesis is an Edge again instead of being swallowed by it.
  - A title on a page that is mostly a stat block set in large type ("Snapjaws") is found by standing larger than the lines above and below it. The block was named after the scene it is in.
  - A block with no pools of its own is a kind of the creature before it only when that creature is within a few pages. "City Walls" no longer borrows a snake's pools.
  - A form to fill in ("Primary Pool: See Milestone Two") is left as text.
- **Tags printed as a list.** Under "Weapon Tags", "Armor Tags" or "Tool Tags", every paragraph that opens with a name and a colon is a tag of that kind. A Trick a tag grants stays in the tag's text. The Delver's Guide gave three tags of ten thousand characters; it now gives 76.
- **A manuscript's tables.** Rows between `[TABLE]` and `[END TABLE]` are never titles. Under "Example Weapons", "Example Armor" and "Example Tools" each row becomes a piece of equipment: its name, what it is, its tags and the kind of weapon it is listed under.
- **Kalm rituals.** Under "… Rituals", an entry that opens on its prerequisites is imported as a ritual of that Calling.
- **What the Delver's Guide draft gives now:** 17 Paths (6 Communities and Settlements, 4 Dogmas, 3 Dialectics, 4 Callings), 30 Theses, 23 Syntheses, 36 Sorceries, 4 Kalm rituals, 16 antagonists (the three creatures of the adventure, the summoned snake and the 12 settlement defenses), 2 Qualities, 4 Antitheses, 76 tags, 40 pieces of equipment, 40 status effects, 20 area effects, 124 Tricks, and the rest of the book as 299 journal pages.
- **Other books read by shape gain from the same changes.** Both ashcans import their tags one by one, The World Below's ashcan names an antagonist it used to call after its scene, and the Steam Wars manuscript gives four vehicles that were run into the one before them.

# v 0.1.30

- **Contact tags from every game, in one list.** The tag drop-down now holds all 21 tags the books suggest: the nine of the Core Manual, *Archive* from At the Gates and Curseborne, *Bribes*, *Healer*, *Loyal* and *Training* from The World Below and Monster Kingdoms, and Jadestorm's *Authoritative*, *Cool*, *Persistent*, *Popular*, *Powerful*, *Reliable* and *Sympathetic*. Hovering over a tag says what it means, and for a tag not every game lists, which games do.
  - **In the Character Builder**, as before: one drop-down per dot.
  - **On character sheets**, a tag button beside each contact's tags opens the same list. Picking a tag adds it to the contact; picking one it already has takes it off. The text box stays, for tags of your own.
- **Equipment can be narrowed by what it is.** In the Character Builder, the equipment list has a drop-down for Weapons, Armor, Gear and Vehicles, and is listed in that order.
- **Pictures.**
  - The Character Builder's first step has a **Choose picture** button for Foundry's file browser, and a **Tokenizer** or **Tokenizer 2** button when that module is active in the world. A token made there is shown beside the portrait and goes onto the character.
  - The Antagonist Builder has had the same three buttons since v 0.1.24. Both builders now say, when neither module is active, that the button appears once one is.

# v 0.1.29

**Character Builder**

- **Over budget shows red.** A count that has gone past what the step gives turns red: a Path's Skill dots, each Arena's Attribute dots, free Skill dots, contact dots, and the dots or number of Edges, spells and the rest. For Skill and Attribute dots the boxes turn red too. Short of the budget is still orange; on it, green.
- **Read the whole entry before choosing.** Hovering over a row in a list, or over a Path card, opens a card beside it with the full text, its prerequisites and what it gives. Move the pointer onto the card to scroll it. It closes when the pointer leaves.
- **Momentum Generators are a drop-down**, filled from the Path that suggests them: the ancestry in The World Below, the philosophy in Jadestorm, the heritage in Monster Kingdoms. A box beside it takes one of your own. Until that Path is chosen it is a plain text box.
- **A sentence that introduces a list stands on its own line**, in bold, above the list (*Momentum Generators for elvs include:*), instead of ending the paragraph before it. This applies to the text shown in the builder; the items themselves are not changed.

# v 0.1.28

**Character Builder: choices you can read before you make them, and lists that show only what your character can take.**

- **Paths are cards, not a drop-down.** Hover over a Path to read what it is and what it gives; click to choose it, click again to take it back. Once chosen, its full description from the book is shown under the cards, with its Skills, Attribute dots and anything else it lists.
- **At the Gates has no Major or Minor Paths**, and the builder no longer says it does. A Heritage and an Upbringing still give 4 Attribute dots and 3 Skill dots, a Profession 10 and 6.
- **At the Gates Perks and advantages are shown, not typed.** Choosing a Heritage shows its Perk; choosing an Upbringing shows its advantages. Both are written on the character's sheet when the Storyguide creates it.
- **Pillar of magic and Keystone Block are buttons.** The Pillars offered are the ones your Profession teaches; the Keystone Blocks are those of the Pillar you chose; the spell list shows that Pillar's spells only.
- **A Profession brings its own technique and starting gear.** Both are added when you choose the Profession and swapped if you change it. The second technique is offered from the Profession's Art only.
- **Only what you qualify for is listed.** Edges, Theses, Syntheses, spells, Sorceries and techniques with prerequisites are hidden until the character meets them: the right Path, enough dots in a Skill or Attribute, another Edge, or (for At the Gates spells) the Echelon.
  - Each row shows its requirements one by one, ticked as met. A requirement that is another Edge can be opened from the row.
  - **Show what I do not qualify for** (top right) lists the rest, marked with what is missing.
  - A pick the character stops qualifying for, after a change further up, is flagged on its step and in the review.
  - A line the books word in a way the builder cannot read is shown with a question mark instead of being hidden.
- **Lists can be narrowed by the book's own groups**: a Pillar and Block, a practice, an Art. With **Every game** ticked, each group carries its game's name.
- **Contact tags are chosen from a list**, one per dot: Dangerous, Fence, Influential, Informant, Investigator, Mentor, Moneyed, Security, Sneaky. Hover over a tag to read what it means, or write your own.
- **Attributes and Skills have tooltips**, in the builder and on character sheets. A Skill's tooltip gives its game's own examples; an Attribute's says what it measures and lists the Skill actions that game pairs with it.
- **"Add a contact" is no longer struck through.** On a full step the next section's rule was drawn across it.

**Items**

- **Required items.** A Path, Edge, spell or technique has a box for the items it needs. Drag an item onto it to link it; click a link to open that item. The printed prerequisites line stays, for what is not an item.
- **The importer links them.** After a book is imported, each item's prerequisites are matched to the Paths, Edges and powers of the same compendium and linked. Names it cannot find are listed unlinked.
  - For a book imported before this version, run the import again into the same compendium: nothing is made twice, and the links are added.
- **The description box grows with the window.**

# v 0.1.27

**Character Builder: make a character step by step, in any of the games, with the Storyguide's approval.**

- **Where it is**
  - A **Character Builder** button at the top of the Actors tab. Every player can use it. `game.spu.characterBuilder()` opens it from a macro.
- **Step 0: the game**
  - A drop-down with every Storypath Ultra game in the system: the Core Manual, At the Gates, Curseborne, The World Below, and the three drafts (Steam Wars, Jadestorm, Monster Kingdoms). It starts on the world's own game.
  - Changing the game starts that game's steps over; the name, concept and picture are kept.
- **The steps are the book's own**, in the book's order, one at a time. Each shows the rule in short with its page, counts what you have placed against what the step gives, and lists what is still missing.
  - **Core Manual:** Concept, Major Path, Minor Paths, Finalize statistics, Aspirations.
  - **At the Gates:** Concept, Heritage, Upbringing, Profession (techniques, Pillar, Keystone and three spells), Round out, Bonds, Aspirations.
  - **Curseborne:** Concept, Lineage (with torments), Family (only the Families of your Lineage are offered), Role, Finalize statistics, Edges and spells, Bonds, Aspirations.
  - **The World Below:** Concept, Dawn (ancestry, community or settlement, dogma, guild), Dialectic, Calling, Personal interest, Heroic talents, Forging the party.
  - **Steam Wars:** Concept, Role, Alliance, Origin, Finalize, Forming the crew.
  - **Jadestorm:** Concept, Hook (origin, bloodline, philosophy), Discipline, Nether, Personal interest, Jadebearer powers, Forming the party.
  - **Monster Kingdoms:** Concept, Kingdom (realm, heritage, house, doctrine; only the houses of your heritage are offered), Mantle, Dusk, Personal interest, Nefarious talents, Forging the squad.
- **Paths**
  - Paths come from the world and the compendiums, so import the game's book first. A Path that is not there can be written in by hand.
  - Where a game lets you choose, tick which Path is the Major one. The dots follow: 6 Skill dots, 10 Attribute dots and 3 contact dots for the Major Path; 3, 4 and 1 for a Minor one.
  - Skill dots go only into the Skills the chosen Path teaches. Attribute dots are counted per Arena, as the Path lists them.
- **Edges, spells and the rest**
  - Each list is searchable and shows the rating, the book's group and the prerequisites; hover for the text. Dragging an item onto the window adds it too.
  - Budgets follow the game and your Major Path: The World Below gives 8 or 7 dots of Theses, 6 or 5 of Syntheses and 4 or 3 of Sorceries; Jadestorm 7 or 5 dots of Edges, 3 or 1 Chains and 3 or 1 Gateway Sorceries; Monster Kingdoms 8 or 7 dots of Edges, 2 or 1 sceptres and one crown; Curseborne and Steam Wars 5 dots of Edges.
  - Something the compendiums do not hold can be written in by name.
  - **Every game** (top right) also offers the other games' Paths, Edges, spells and gear.
- **Saving and approval** work as in the 10,000 Swords charactermancer.
  - **Nothing saves on its own.** Closing the window with unsaved changes asks first.
  - **Save to chat** puts the draft on a chat card whispered to the Storyguide and the player. Saving again updates the same card.
  - **Open in the Character Builder** on the card works for the player who saved it and for any Storyguide. Other players do not see the button.
  - **Submit to the Storyguide** marks the card *Waiting for approval* and whispers a line to the Storyguide.
  - **Storyguide review.** The Storyguide opens the card, can change anything, and can leave a note that shows on the card. **Send back for changes** returns it to the player with the note.
  - **Only a Storyguide can create the character.** *Create character in the Actors tab* asks for the owning player and lists anything still missing; the Storyguide may create it anyway. The card then shows **Created** and the draft is locked.
- **The character** gets its game's sheet, Attributes and Skills, contacts (with their Path and tags), bonds, Aspirations, Momentum Generators, the game's own traits (Echelon, Keystone, torments, Entanglement, Jade, Infamy), and its Paths, Edges, spells, techniques and gear as items, the Major Path marked.

**Enhancements are set up on import.**

- An Edge, spell, Path, technique, power, Quality or status effect whose text gives an Enhancement (*gain +2 Enhancement to actions to keep it hidden*) is imported with that Enhancement on it: its value, whether it stacks, and what it is for. It can be clicked in the roll window straight away.
- The preview row shows what was read (*Enhancements: +2, +1 stacks*).
- The Character Builder does the same for the items it puts on a new character, when they have none set.
- A bonus the text gives to someone else (*attackers gain +1 Enhancement*) and penalties are left out. Equipment keeps the rating its tags give.
- Items imported before this version are not changed. Import the book again into a new compendium, or add the Enhancement on the item.

# v 0.1.26

**The importer reads character sheets, and keeps loose text in one journal.**

- **Character sheets**
  - A character sheet printed as text (Concept, the Path lines, Skills, Attributes, Contacts, Aspirations, Bonds, Equipment) is imported as a **player character**, not as a Path or a Rule.
  - The character gets its Attributes and Skills, Aspirations, Momentum Generators, contacts (with their Path, rating and tags) and bonds.
  - Its Paths, Edges or Perks, Theses and Syntheses, spells and Sorceries, techniques, powers and equipment become items on the sheet. Path Skills are taken from the marks beside each Skill. Items take their rules text from the same import, the world or a compendium when one of that name is found.
  - The short form with numbers in place of dots is read the same way, and so is a draft that sets each line of the sheet as a title.
  - The write-up above the sheet goes into the biography. Lines the sheet has no field for (*Grace: 2*) go into the notes.
  - This works in every reader: the Ashcans' ready-made characters, and the worked examples in the Core Manual and the Jadestorm draft.
  - Characters are filed in a *Characters* folder beside *Antagonists*. The compendium the importer makes for a book's actors is now named *Actors*; one made earlier as *Antagonists* is still used.
- **One journal instead of loose Rules**
  - Text that is no item, character or antagonist is no longer made into Rule items. It goes into **one journal named after the book**, a page for each titled section, in the book's order. A chapter from the contents page gets a title page, with its sections one level below it.
  - The journal has its own destination (a new compendium, a world folder, or an existing one). Importing the book again adds only the pages that are missing.
  - In the preview, giving an entry another type moves it between the journal and the items: a page can be made a Quality, an item sent to the journal.
  - The rulebooks the importer knows still make their own Rule items where the book has rules that are items.
- **More found by shape**
  - A title that a character sheet lists by name (a Path, a spell, a Thesis) is read as what the sheet says it is.
  - At the Gates: a title with a *Cooldown* line is a spell, under the Pillar and Block whose titles stand above it; a title under *The Art of …* is a technique of that Art.
  - The World Below: a name in capitals with its rating in dots is a title even in ordinary type, and under *Thesis*, *Synthesis* or *Sorcery* it is that.

# v 0.1.25

**The importer reads any Storypath book, not only the rulebooks it knows.**

- **Why**
  - The importer had a reader for each core rulebook, built on that book's page numbers. Fed another book of the same game (the *Curseborne Player's Guide*, the *Tasty Bit Omnibus*), it took the book for the rulebook, looked on the rulebook's pages, and found next to nothing: no antagonists, no Paths.
- **Reading by shape**
  - A new reader takes everything it can recognise by how it is printed, wherever it stands in the book:
    - a stat block (Template, Drive, Primary Pool…) is an **antagonist**, with its Qualities and powers;
    - a title above *Path Skills* is a **Path**; above *Cost* and *Attunements*, a **spell** or ritual (with its Advances); above *Type*, a **power**;
    - a title rated in dots is an **Edge**, or an **Heirloom** under Gear, Relics or Artifacts;
    - a title a stat block lists among its Qualities or powers is that **Quality** or **power**;
    - *Resolution* marks a **status effect**, *(Minor to Major)* an **area effect**, a list under a *Tags* title its **tags**, *Cost: 2 hits* a **maneuver**;
    - every *Name (2 hits): …* line is a **Trick**, and every row of an equipment table a piece of **equipment**.
  - With the layout on *Recognise the book*, a rulebook the importer knows is still read by its own reader. Any other book is read by shape, and a note in the preview says so. *Any Storypath book: read everything by its shape* in the layout list forces it.
- **Names the book prints as pictures**
  - A chapter whose title is artwork takes its name from the contents page (*The Doppelganger*, *Harrowed*, *Nexus*…).
  - A Family's Path headed only *Path* is named from its own text.
  - A stat block with no name anywhere is still imported, as *Unnamed antagonist (p. N)*, for you to rename.
- **Antagonists**
  - A creature printed in steps (*Template: Fright/Terror*) becomes one antagonist per step.
  - Each antagonist's Qualities and powers take the rules text printed nearest to it, since a chapter often words them for its own creature.
  - A chapter about one creature goes into that creature's notes: its write-up, how to use it, its story hooks.
  - A person the book writes up with *Escalations* but no numbers (London Myers, Charley, CJ Keene…) becomes an antagonist with the chapter creature's traits, and a note saying so.
  - Antagonists are filed in a folder named after their chapter when it holds several.
- **Nothing is dropped**
  - Every other titled section is kept as a **Rule**, filed under its chapter. A new checkbox, *Keep every other titled section as a Rule*, turns this off.
  - Something printed several times (a Quality repeated for each creature that has it) is kept once.
- **Fixes found on the way**
  - *Injuries: 10* on page 10 was taken for a page number and lost.
  - *Jinx 4* was read as a power called "Jin" with four uses.
  - *Enhancements: +1/+2 Lies* lost its words on all but the last step. This also corrects 19 Curseborne and one Monster Kingdoms antagonist from the rulebooks: import them again to pick it up.
  - A stat block set in large type no longer loses the end of a list that wraps onto the next line.
  - A book loaded from a file is named after the file unless it is one of the rulebooks the importer knows.
  - Pasted text with no page numbers from a known game is read by the plain reader, where it used to give nothing.

# v 0.1.24

**Antagonist Builder improvements.**

- **Book groups for Qualities, Spells and Powers**
  - The builder's list now sorts Qualities, Spells and Powers into the groups their books use, for example *Dread Powers* in Curseborne and *Antitheses* in The World Below. They show as folding groups under *Ruleset › Kind › Group*.
  - New filters for kind, ruleset and book group, plus a *Sort by* choice: *Book group* or *Name*.
  - You can drag a row from the list straight onto the antagonist.
- **Multiple Enhancements**
  - An antagonist can have as many Enhancements as you like. Each one has a value and the actions it applies to, for example *+2 Close Combat* or *+1 Stealth, Intimidation*. Leave the actions blank for an Enhancement that applies to any action.
  - The builder shows the total against the tier's template and marks any Enhancement above +3.
  - An antagonist's roll dialog offers each Enhancement by name, with the actions it covers.
  - Antagonists made before this version keep their Enhancement text, and the builder splits it into separate entries.
- **Drag an antagonist in to load it**
  - The long list of every antagonist is gone. To scale or change one, drag it into the builder from the Actors sidebar, a compendium or the Compendium Browser. *A new antagonist* still starts from the tier's template.
- **Rename Qualities, Powers and Spells**
  - Every Quality, Power and Spell on the antagonist has an editable name. Saving in place also renames the items on the actor.
- **Pictures**
  - Click the portrait, or press *Choose picture*, to pick one with Foundry's file browser. The token follows the portrait unless the token already has its own picture.
  - If **Tokenizer** or **Tokenizer 2** is active, a button opens it to make the portrait and token. The results, and Tokenizer 2's token settings, are saved with the antagonist.

# v 0.1.23

**The Antagonist Builder.**

- **Antagonist Builder**
  - A new *Antagonist Builder* button at the top of the Actors sidebar, for the Storyguide. Every antagonist's sheet also has *Scale in the Antagonist Builder* in its header menu.
  - **Rulesets:** pick any of the Storypath Ultra games, and one of that game's tiers. Each game uses its own tier names:
    - Core: Grunt, Professional, Villain, Nemesis
    - At the Gates: Grunt, Adept, Elite, Archon
    - Curseborne: Shiver, Fright, Terror, Nightmare
    - The World Below: Pest, Blight, Scourge, Horror
    - Steam Wars: Non-Combatant, Generalist, Specialist
    - Jadestorm: Nascent, Risen, Worthy, Eternal
    - Monster Kingdoms: Scum, Bastard, Tyrant, Beyond
  - **A new antagonist** starts from its tier's template, as each book prints it.
  - **An existing one:** pick any antagonist in the world or the compendiums (searchable), or drop one on the window.
    - Choosing another tier scales it up or down: pools move by the difference between the two templates, and Defense, Integrity, injuries and armor keep their place in the new tier's range. A creature tougher than its template, such as one with natural armor, stays tougher.
    - The tier's name follows too: *Arachniida (Blight)* becomes *Arachniida (Horror)*.
    - Choosing another ruleset moves it to the same step on that game's tiers.
  - **Traits:** change every trait with + and − buttons. Each shows its tier's range from the book and is marked when it falls outside. Pool actions, Enhancement, Drive, Extras and (in At the Gates) Echelon and Energy are there too.
  - **Qualities, powers and spells** can be added from every game's compendiums and the world, searchable and filtered by kind and ruleset. You can also drop them on the window, or remove them.
    - Each list shows how many the tier should have: Qualities, and the game's own name for powers (Arts, Dread Powers, Antitheses, Moves, Dire Powers).
    - Give a power more uses each scene, or make it free to use (∞).
  - **Nothing is saved until you choose:**
    - an antagonist of the world can be saved in place or as a new one;
    - one from a compendium is always copied into the world;
    - *Undo changes* goes back to how it was loaded.

# v 0.1.22

**A Compendium Browser, compendiums sorted the way each book sorts them, and Tricks grouped by kind.**

- **Compendium Browser**
  - A new *Compendium Browser* button at the top of the Compendium Packs sidebar, for every player. It lists every Item and antagonist in the compendiums you can see, in one place.
  - Search by name, or by the text too. Filter by type, compendium, folder (a whole part such as *Daemons*, or one of its folders), kind of Trick, or an antagonist's tier. Sort by name, type, compendium or folder.
  - Click an entry to open it. Drag it onto a sheet, the sidebar or the scene.
- **The importer sorts each book the way the book does**
  - Inside each type's folder, entries now go into folders for how their book groups them:
    - At the Gates techniques by Art (Control, Command, Succor…) and spells by Pillar and block.
    - Spells of the other games by Pillar, Wisdom or sorcery group.
    - Paths by kind (Heritage, Family › Dead, Kingdom › Realm…), Edges by the group the book prints.
    - Powers by suite, status effects as Combat, Social or General, area effects by level, tags as weapon, armor or tool tags.
    - Tricks by kind (see below).
  - Antagonists go into the parts of each bestiary, for every game:
    - At the Gates: Dragons, Incarna, Jabunta, the People of Everend, and *Daemons* › *Lesser Daemons* and *Sovereigns*.
    - Curseborne: Minions, Mundane People, Cursed Mortals, Strange Creatures and Shattered Spaces.
    - The other games: the kingdoms of Monster Kingdoms, the kinds of foe in Jadestorm, and the settings of the Core Manual.
    - The tiers of one creature (*Cops (Shiver)*, *Cops (Fright)*) share a folder of their own.
  - The preview shows the folder each entry will go in. The *Sort into folders* option does it all, and is on by default.
  - Importing a book again into the same place moves what was imported before into the new folders, so compendiums you already have can be sorted without starting over.
  - At the Gates: the eight Sovereigns are now imported as antagonists, each with the Sovereign Outburst. Their Tricks need the Sovereign summoned, like a lesser daemon's magic.
  - Fixed in Jadestorm: about forty rules headings early in Chapter Four were read as status effects. Some of them made general Tricks such as Dodge look as if they needed an item first.
  - Fixed in Monster Kingdoms: a creature named on a line of its own above its italic habitat line (the Draoidi Lich, Doppelgangers, Royal Hydras, Lichens Inchoarite) was missed or took a kingdom's name.
  - At the Gates: the titles of the Trick lists (General, Teamwork, Movement, Defense, Investigation…) are read, so more Tricks know which list they belong to.
- **Buying a Trick**
  - Tricks are grouped by kind: Universal (Assist, Bolster, Complicate, Shockwave, teamwork), Combat (universal combat, Defense, Close Combat, Ranged, weapon tags…), Social, Investigation, Crafting, Magic and Supernatural, and the rest. Each kind is split into the lists the books print. The actor's own Tricks come first.
  - Search the list, and choose which source to show (the actor, the world, or one compendium). Each Trick says where it comes from.
  - Picking a Trick fills in its cost. A fixed cost is set and locked. A cost chosen when bought (*1–3 hits*, *2+ hits*, *variable*) starts at the least it allows, usually 1, for you to raise, and stays within the Trick's range. *Pull Your Punch* costs 0, as printed.
  - Tricks that cost more hits than you have left are greyed out.
  - This works for Tricks already in your compendiums too: their kind is read from the list name the importer put at the top of each Trick.

# v 0.1.21

**Skill tooltips for every game, the new games' logos, and Kaos on the left.**

- **Skills**
  - Hover over a Skill on any character sheet to see what it covers in that character's game, with the kinds of action that game's book gives as examples and the Attribute each one goes with. Each game has its own: in At the Gates Esoterica can unleash a magical attack, in The World Below it is the lore of Kaos, and in Steam Wars Pilot drives steam rigs. Written in our own words from each book's Skill chapter.
- **Logos**
  - Trinity Continuum: Steam Wars, Jadestorm and Monster Kingdoms sheets now show each game's own logo, taken from its draft manuscript, in place of the plain title. The Steam Rig sheet carries the Steam Wars logo, and an antagonist of any of these games shows its game's logo.
- **Kaos level (The World Below)**
  - It has moved out of the system settings to a button in the Token controls on the far left, for the Storyguide only. The button shows the current level. Click it to pick 0 to 3, each named for its strata and its Complication, or to roll it with 6 dice as the book describes. The button only appears in a world that plays The World Below.
- **Each game's own options are labelled**
  - The system settings are grouped under headings: those for all Storypath Ultra games, and those for At the Gates.
  - In the roll window, the options only one game uses (Kaos for The World Below, steam dice for Steam Wars, Jade for Jadestorm, curse dice for Curseborne) sit in a box named for that game.

# v 0.1.20

**Three new games from their draft manuscripts: Trinity Continuum: Steam Wars, Jadestorm and Monster Kingdoms.**

Each is a game of its own in the Game setting and on every character, like The World Below. They are read from drafts, so the sheets say so: rules and page numbers can change before the books are printed.

- **Trinity Continuum: Steam Wars**
  - A character sheet with Role, Alliance and Origin, a *Steam & Rig* page for the steam dice in your pool, the Crew Aspiration and the rigs of the world.
  - A new actor, the **Steam Rig**: headcab, class, booms, legs, crew and armaments; Armor and the four Ruin levels (Scraped, Dented, Ruptured, Inoperative) as boxes, with what each gives the crew once filled; and the rig's steam dice, with *Fired* and *Vent* buttons. Station Tricks, armaments, rig status effects and Qualities are kept on it as items.
  - The roll window asks how many steam dice are in the pool. They take the place of ordinary dice and are drawn in copper. The card counts the hits on them (only those buy Steam Dice Tricks) and names a **rousing success** or a **pernicious failure**.
- **Jadestorm**
  - A character sheet with Hook (bloodline, origin and philosophy), Discipline and Nether, and a *Jade* page: the Jade pool and the most it can hold, Momentum Generators, Sorceries by tier and Chains.
  - Working a Sorcery or a Chain rolls its Skill with the Jade pool, drawn in green. A 1 on any Jade die costs Jade (Gateway 1, Storm 2, Crown 3, a Chain 1) and the sheet is lowered for you; a Sorcery the pool cannot pay for says how many Injury Levels it takes instead. A Sorcery carries the Complication of its tier.
  - *Gamble* rolls the Jade pool alone after a Chain takes hold, doubling on 9s and, from the fourth gamble, on 8s.
- **Monster Kingdoms**
  - A character sheet with Kingdom (realm, heritage, house and doctrine), Mantle and Dusk, and a *Sceptres & Crowns* page: infamy and what it gives, Momentum Generators, sceptres to wield with their Skill + Attribute, and crowns.
- **Importer**
  - Three new book layouts read the draft PDFs, and *Recognise the book* picks them by itself. A draft is read by its titles, since its page numbers move with every version.
  - Steam Wars: Paths, Edges, status and area effects, tags, rig Complications and status effects, headcabs, rig classes, prebuilt rigs, crew and rig Qualities, Storyguide characters and Tricks.
  - Jadestorm: the parts of a Hook, Nether and Discipline Paths, Edges, status and area effects, tags, Sorceries, Chains, antagonist Qualities and Moves, the foes of Eos and Tricks.
  - Monster Kingdoms: kingdoms, heritages, houses and doctrines, Mantles, Dusk Paths, Edges, sceptres, crowns, status and area effects, tags, Monstrous Qualities, Dire Powers, antagonists by tier and Tricks.
  - A spell item has a Difficulty and a Duration for Jadestorm, and its Game choice lists the two new games that use it.
- **Fixed**
  - A book whose text holds a note in square brackets on a line of its own (a draft's “[TABLE]”) was taken for marked entries and nothing was read.

# v 0.1.19

**The roll window lists what you have.**

- **Enhancements**
  - Click into the Enhancements field and every Enhancement the character's items offer drops down: its name, how much it adds, the item it comes from, what it is for, and a mark if it stacks. Hover for the full text; type to narrow the list. Nobody has to know their sheet by heart.
  - Click one to add it as a tag above the field; the ✕ on a tag takes it off. One that stacks stays in the list and can be added again; one that does not stack leaves the list once chosen.
  - The total is shown as you go. Of the Enhancements that do not stack only the highest is added — the others are struck through — and those that stack go on top, to +5 at most.
  - To write one in, type its name, set how much it adds and whether it stacks, and press **+**.
  - Where an Enhancement has no note of its own, the start of the item's description is shown instead.
- **Complications**
  - The same tags-and-field picker replaces the four rows: write what goes wrong, choose its level, press **+**. Each shows as a tag, and the chat card lists them to buy off as before.

# v 0.1.18

**Named Complications, Tricks you can read before you buy, and prerequisites that are checked.**

- **Complications**
  - The roll window takes up to four Complications, each with its level and a few words on what goes wrong. The chat card lists them by name; buy each off or let it happen, and *Add a Complication* puts another on a roll that is already on the table.
  - The rule follows the game. In the Core Manual, At the Gates and Curseborne each Complication is bought off by itself. In The World Below buying off the largest settles them all. The card says which rule is in use.
- **Buying a Trick**
  - The window lists every Trick with its cost. Pick one to read what it does and what it needs; hovering shows the same in a tooltip. The text cannot be edited there. A Trick bought keeps its text as a tooltip on the chat card.
  - A Trick's *Available to* field is checked when it is written as “Has: Name” (the character must have an item of that name) or “Summoned: Name” (a creature of that name must stand in the scene). A player cannot pick a Trick that fails the check; the Gamemaster can, and is told why it failed. Anything else written there is shown but not checked.
- **Enhancements**
  - The roll window already knows which Enhancements stack (0.1.17): only the highest of those that do not stack is added, and the ones that stack go on top.
- **The importer reads Tricks from every book**
  - At the Gates 160, Curseborne 85, The World Below 54, and 30 more from the Core Manual (152 in all): the lists in the rules, the boxes, and the Tricks printed inside the Edge, tag, status effect or relic that grants them.
  - A daemon's magic in At the Gates becomes Tricks marked “Summoned: Flagros” and so on (67 of them), so they can only be bought while that daemon is in the scene. A Trick printed inside another entry is marked “Has:” that entry.
  - Tricks read from a box no longer keep the hyphens of their line breaks.

# v 0.1.17

**The Core Manual, read again: how Enhancement adds up, and an importer that knows the book.**

- **Enhancement follows the Core Manual (p.18)**
  - Only the highest Enhancement counts on a roll, unless one says it stacks; then it is added on top. Version 0.1.15 added every Enhancement picked together.
  - Each Enhancement on an item has a *Stacks* box, and the roll window has a second field for Enhancement that stacks. Chips that stack are marked. The chat card names any Enhancement that was left out, and the total is still never more than +5.
- **The importer reads the Storypath Ultra Core Manual**
  - The book has its own layout, recognised by itself like the other three. It makes 579 entries: 122 Tricks, 122 Powers, 69 Edges, 67 Paths, 61 tags, 35 status effects, 27 area effects, 23 Qualities, 19 relics and championship titles, and 34 antagonists.
  - *Core rules:* general, defense, combat, investigation, influence, integrity, crafting, vehicle, chase and large-scale Tricks; the status and area effects; weapon, armor, tool and vehicle tags; the antagonist templates and Qualities; the example Paths, Edges, power suites and maneuvers.
  - *Pinfall from Grace, Body Slams from Hell:* Paths, miracles, Moves, relics, championship titles, antagonist powers and the demonic wrestlers.
  - *Galaxy Vortex Prime:* Paths, Edges, the esper powers step by step, space status and area effects, spaceship tags, space combat Tricks and the inhabitants of the Spiral.
  - *Razorbeak Mountain:* Paths, tags, status effects, ancestry and elemental powers, Edges, relics, large-scale units, antagonist Qualities and the Storyguide characters.
  - An entry whose name is used in more than one of the games says which game it is from.
- **Antagonists in every book**
  - "Powers:" in a stat block is read as the antagonist's powers.
  - "Arts (Adept Only): …" over several lines now marks every Art on those lines, not only the first line's (the Ghosts of At the Gates).

# v 0.1.16

**Hotfix.**

- The roll window opens again. Version 0.1.15 read an actor's items in a way Foundry does not allow, so every roll stopped with an error.

# v 0.1.15

**Enhancements you click, Tricks you buy from the roll, and an importer that files what it makes.**

- **Enhancements on items**
  - Paths, Edges, Powers, Equipment, Qualities, Status Effects, Area Effects, Techniques and Spells each have an *Enhancements* list on their sheet: what it helps with, how much (+1 to +3) and when it applies.
  - The roll window shows every Enhancement the actor's items offer as a row of chips. Click the ones that apply; they are added to the roll and named on the chat card. A piece of equipment's own Enhancement rating is offered the same way, dimmed while it is not equipped.
  - Rolling from an item's own row starts with that item's Enhancements picked.
  - Several sources together still give at most +5; the card says so when the total is cut down.
- **Spending hits on the roll card**
  - A successful roll's card now keeps count of its extra hits. Buy off the Complication or let it happen, and press *Buy a Trick* to pick a Trick from the character, the world or a compendium (or name one) and pay for it. Each purchase is listed on the card with its cost and can be taken back; the outcome and the hits left update as you go.
  - Only the roller and the Gamemaster see the buttons.
- **Importer**
  - What is imported is sorted into a folder for each type — Paths, Edges, Theses, Syntheses, Powers, Tricks, Weapons, Armor, Vehicles, Equipment, Qualities, Status Effects, Area Effects, Tags, Rules, Techniques, Spells and Antagonists — inside the folder or compendium chosen. Untick *Sort into a folder for each type* to keep everything in one place as before.

The Enhancement picker and the spending of hits on the roll card follow the way [Ethaks' Curseborne system](https://github.com/Ethaks/curseborne) does them. They are written from scratch for this system; none of that system's code is used.

# v 0.1.14

**The importer's loose ends from the review.**

The counts are now 485, 489 and 728 entries for At the Gates, Curseborne and The World Below.

- **Equipment tables are imported**
  - The PDF reader now recognises a table (a row of column titles with Description and Tags) and reads it row by row, so each line of an equipment list becomes its own Equipment item with its name, tags and description. The list it came from and its rank are kept at the top of the description.
  - *At the Gates:* 83 items — weapons, focuses, armor, tools, one-use items and vehicles. *Curseborne:* 28 — weapons, ammunition, armor and tools. *The World Below:* 83 — weapons, tools and armor.
  - Weapons and tools get their Enhancement and armor its Armor from the tags ("Padded ×2" counts twice).
  - *Curseborne:* the tool tags (Exceptional, Expendable, Eye-Catching, Fast, Huge, Multiuse, Rugged) are read too.
- **Boxes of fiction no longer leak into entries**
  - A box that runs the whole width of a two-column page can come out part large type, part ordinary type. The ordinary lines are now told by their width and left out with the rest of the box. Keen Sense, Eryhulk, Well Worship, Scarab, Hobgob and the Ipreceans in The World Below read cleanly, as do House Báthory and The Premiere in Curseborne.
  - A paragraph cut in two by a picture is joined again where its second half opens on a name (Eryhulk, Grappled, Exhausted, To Glory!).
- **Families of creatures**
  - Where a family prints the traits its kinds share under its own title, each kind now gets them: the Oozes of At the Gates (Laughing Dews, Elemental Puddings) and the Haemexii and Oozes of The World Below. What a kind prints for itself stands in place of the family's, and "replace the Mindless quality with Willful" is followed.
  - A kind printed as numbers alone (Mages and Summoners, Soldiers and Brigands, Craftsmen…) is described by its family's introduction.
- **Smaller**
  - "high-ranking", "Soul-Touched" and the like keep their hyphen when broken over a line.

# v 0.1.13

**A full review of the importer against the three rulebooks.**

Every entry the importer makes from At the Gates, Curseborne and The World Below was checked against the books. The counts are now 402, 454 and 645 entries.

- **Entries that were missing and are now read**
  - *The World Below:* Theses, Syntheses and Sorceries rated as a range ("• to •••") and those on pages where the titles are no larger than the text — 36 more Theses and Syntheses and 6 more Sorceries. Infernites and the Well Liches now have their own stat blocks, and each kind of Spirit comes at each of its steps.
  - *Curseborne:* the Healer Role, the Maneuverable and Heirloom Edges, the Awed, Agony and Burning status effects, the Crowded and Vertiginous area effects, the Brutal tag, the Attentive quality, The Devil's Mark, and four adversaries (Hunting Beast, Monster Traps, The Betrayed, Hobgobs) whose stat blocks are set in slightly larger type.
- **Entries that were cut short or mixed up**
  - An entry that runs over the page, past a box, or past the last page of its chapter is now read to its end (Legacy, Weakened, Malleable, the Void Monster, Wulfegarls, the Primal Lineage and others).
  - Words broken at the end of a line are put back together, using the book as the dictionary: "physi-cal" reads "physical" and "life-defining" keeps its hyphen.
  - Lines the PDF holds without spaces get their spaces back.
  - A drop capital that is a word of its own keeps its space ("A character").
  - Curseborne Families read both of their Secret Spells, and a Path Attribute printed without its number is worked out from the total.
  - Stat blocks: a value that wraps inside brackets, a block split by a story seed, a name printed over two lines ("Resurrection Jake/John Doe/Jack the Ripper"), Soul values for each step, and "None" no longer read as a quality.
  - Names set in small capitals are capitalised throughout ("Spring Dragons").
- **PDF reading**
  - A page is split into bands at a section title in very large type, so the text above it in both columns is read first.
  - A box of fiction set into the columns is lifted out even when its lines have baselines of their own, so the columns either side read cleanly (Curseborne's status effects page).
  - Columns with a narrow gutter are no longer read across, and a title set a little out into the gutter no longer breaks the page.
- The World Below Paths no longer come in marked as the Major Path; choose it on the sheet.

# v 0.1.12

**Fix: fields that wrap onto a second line.**

- **Importer**
  - A Prerequisites line that the book wraps onto the next line ("…Dogma: The Temple of" / "the Benevolent Earth…") is now read whole, and no longer runs on into the description.
  - The same goes for every field a description opens with: Prerequisite, Injuries and Type on Antitheses and Dread Powers, Cost and Attunements on spells, and Entanglement, Cost, Range/Scope and Requirements on rituals. Each is now its own line at the top of the description.
  - Applies to Theses and Syntheses, Kalm rituals, Curseborne Edges, spells and rituals, qualities, Antitheses and Dread Powers.

# v 0.1.11

**The importer reads the whole Curseborne and The World Below rulebooks.**

- **Importer**
  - *Curseborne layout:* load the whole book at once. Each chapter is read its own way.
    - The five Lineages and their Families, with Path Skills, Path Attributes and Secret Spell, plus the Role Paths.
    - Status effects, area effects, weapon and armor tags, Heirlooms, and Edges with their dots and prerequisites.
    - Spells with their Practice, cost, attunements and advances, and the rituals.
    - Adversary qualities, Dread Powers (uses per scene), and the adversaries themselves.
  - *The World Below layout:* load the whole book at once.
    - Dawn Paths (Ancestry, Community, Settlement, Dogma, Guild), Dialectics and Callings.
    - Status effects, area effects, and weapon, armor and tool tags.
    - Theses and Syntheses, Sorceries with their Wisdom, style, dice pool and Additional Tricks, and the Kalm rituals.
    - Monstrous Qualities, Antitheses and the bestiary.
  - *One antagonist per step:* a creature printed with every step in one block ("Pest/Blight/Scourge/Horror") becomes one antagonist per step, each with its own pools, defense, injuries and Antitheses. At the Gates creatures printed as Grunt/Adept/Elite are split the same way, and an Art marked "(Adept Only)" goes only to that step.
  - Kinds of a creature ("Ruby Dragons" after "Dragons") take the base creature's stats and add their own.
  - Stat blocks split by a sidebar are put back together.
  - Fiction boxes beside the text no longer break the headings around them.
  - The book is recognised by itself, or choose its layout in the list.

# v 0.1.10

**Fixes from play-testing, and an importer that reads the At the Gates book.**

- **Importer**
  - *At the Gates layout:* the whole book can be loaded at once. Each part is read its own way.
    - Heritage (one Path per focus), Upbringing, Profession and advanced Profession Paths.
    - Status effects, area effects, tags, techniques with their Art, and spells with their Pillar, Block, cooldown and advancements.
    - Antagonist qualities and arts, and the creatures with their Soul, Drive, Arts (uses per scene), Magic and "Using…" sidebars.
  - *Book layout:* the importer recognises the book by itself, or you can choose "Any book" to read by headings as before.
  - *PDF columns:* pages are read in bands, so a full-width introduction above two columns no longer mixes the columns. Drop caps, page numbers and running heads are handled, and italics are kept.
  - *Page numbers* are worked out from the PDF by default (offset "auto").
  - *The PDF stays loaded:* changing the pages, columns or offset reads it again without loading the file again.
  - *New compendium named after the book* is the default destination, for items and antagonists alike.
- **Antagonist sheet**
  - It now has a *Game* choice. An At the Gates antagonist takes that game's colours and logo, shows its Soul, and lists Arts.
  - Qualities, powers (Arts, Antitheses, Dread Powers) and spells each have their own list with a + button.
  - Uses per scene are set on the power's own sheet.
- **All sheets**
  - Each item row shows the first line of its description; click it to read the whole text.
  - Right-click an item to edit it, show it in chat, duplicate it or delete it.
  - Item rows can be dragged.
- **At the Gates**
  - Paths have Techniques, Art, Magic and Starting equipment fields.
  - A technique dropped on the sheet must come from an Art the character's Paths teach, and a spell from her Pillar. The Gamemaster can hold Shift to add one anyway, or turn the check off in the settings.
  - A profession that offers a single Pillar fills in the character's Pillar.
- **Curseborne**
  - Held curse dice are drawn red in the roll card, with a line saying how many there are.
  - Paths have a Secret Spell field, shown on the Paths & Gear tab, and that spell is marked Secret on the Magic tab.
  - Spells no longer have a Block.
  - Spells are laid out like At the Gates spells: description first, then the advances to open.
- **The World Below:** the Paths & Gear tab no longer shows Edges or Powers, and Theses and Syntheses are called by their own names on their item sheets.
- **Settlement:** the sheet showed nothing; it shows now.
- **Momentum**
  - The Disaster button now shows on every failed roll. Without a Complication it is greyed out and says why: by the rules only a roll with a Complication can become a disaster.
  - Momentum changes no longer redraw a sheet while a text editor is open in it. That redraw caused the "setSelection" error.

# v 0.1.9

**The World Below: Kalm, the settlement, Kaotic Retaliations and Antitheses.**

- **Settlement** is a new actor type for the party's home. Create one from the Actors sidebar.
  - *Traits:* Drive, the three dice pools with what the settlement is good at, Defense, Initiative and injuries (4 to start; at 0 the settlement is lost).
  - *Lists:* Specialists, Features, Industries and trade routes, plus a Special text.
  - The pools roll like an antagonist's, for resisting events and advancing Developments.
- **Kalm** on the settlement sheet:
  - A Kalm Aspiration with an Achieved tick.
  - **Roll the Kalm Event** rolls 1d100 on the Kalm Events table and shows the event in chat: what happens, the Resist and Fail results, the Difficulty to resist (3 for a Disaster, 2 for a Setback) and the page.
  - Tick a completed party Aspiration or Kalm Aspiration in the roll window and the card also shows the result two or four rows further down, for the players to choose between.
  - A single result goes straight into the **Kalm history**. With a choice, or when the Storyguide just picks an event, use the list beside the button.
  - **Developments** lists the projects under way and the breakthroughs made on each.
- **Kaotic Retaliations:** a Sorcery roll that leaves a Complication unbought now has a button that rolls 2d10 on the Minor, Moderate or Major table and shows the result in chat.
- **Antitheses and other powers with uses:** a Power now has **Uses per scene**. On the antagonist sheet it shows as "0 / 2"; click to spend one, shift-click to give one back, and the cycle button beside Qualities gives them all back for a new scene.
- **The importer reads "Antitheses:" lines** in a stat block. "Leap ×2" becomes a power named Leap with two uses. Curseborne's "Dread Powers:" line is read too.

The event and retaliation entries are short summaries in our own words with the page to read; the full text is in the book. Not automated: applying an event's result to the settlement's traits, Kalm crafting, and spending experience.

# v 0.1.8

**The World Below joins the system, with its own character sheet.** Choose **The World Below** as a character's Game, or as the world's Game for new characters. It shares a world with the other games like they do with each other.

- **The World Below sheet** follows the sheet in the book, in its deep green, with the book's logo:
  - *Character:* Skills, Attributes, Aspirations (with the **Party** Aspiration), Momentum Generators, Injuries, Theses and Syntheses. The header shows Ancestry, Community, Dogma, Guild, Dialectic and Calling.
  - *Sorcery:* the Kaos level of the area and the character's Sorceries.
  - *Contacts & Bonds:* contacts in three lists, for Dawn, Dialectic and Calling.
  - *Paths & Gear, Biography:* as on the shared sheet.
- **Momentum Generators:** list the feats that earn the party Momentum. The lightning button beside one adds 1 to the pool and says so in chat.
- **Momentum pool:** in a World Below world it holds at most three times the number of players.
- **Theses and Syntheses** are Edges with a **Kind**. An Edge can now be an Edge, a Thesis or a Synthesis, and can be rated up to five dots. A Thesis works on any other game's sheet as an Edge.
- **Sorcery** uses the Spell item with The World Below as its Game: Wisdom, style (simple or supplemental), dots, prerequisites, dice pool and additional Tricks.
  - **Channel** rolls the Sorcery's Skill + Attribute at Difficulty 1 and then shows it in chat. The speech-bubble button shows it without a roll, for supplemental Sorceries that ride on another action.
  - **Kaos level:** the roll window asks for it, starting from "Kaos level of the area" in the system settings. It is added as a Complication, or as Enhancement for a Sorcery of the Kaos Wisdom.
  - **Kaotic Retaliation:** whatever is left of the Complication after buying it down is named on the roll card as a Minor, Moderate or Major retaliation, with a 2d10 roll to click. A failed Sorcery also notes the 1 damage to the caster.
- **Paths:** write Ancestry, Community, Settlement, Dogma, Guild, Dialectic or Calling in a Path's category and the header picks it up.
- **The importer reads Sorceries:** a dotted heading with a "Wisdom:", "Style:" or "Dice Pool:" line becomes a World Below Sorcery with those fields filled. Other dotted headings stay Edges, which is what Theses and Syntheses are; set the Kind to Synthesis on those that need it.

Still to come for The World Below: Kalm and the settlement, the Kaotic Retaliation tables, and uses per scene for Antitheses. The book's Paths, Theses, Sorceries and bestiary are not pre-loaded; bring them in with the importer.

# v 0.1.7

**Curseborne joins the system, with its own character sheet.** It is added the same way as At the Gates: choose **Curseborne** as a character's Game, or as the world's Game for new characters. Curseborne and At the Gates characters can sit in the same world.

- **The Curseborne sheet** follows the sheet in the book, in ash and dried blood, with the book's logo:
  - *Character:* Skills, Attributes, **The Curse** (Entanglement and curse dice), Torments (Accursed and personal), Aspirations, Injuries, Damnation and Inheritance. The header shows the Lineage, Family and Role Paths.
  - *Curse & Magic:* curse dice, spells and Motifs.
  - *Paths & Gear, Contacts & Bonds, Biography:* as on the shared sheet.
- **Entanglement and curse dice.** Entanglement sets how many curse dice can be held: 5 at Entanglement 1, 7 at 2 and 3, 9 at 4. Click a die to set how many are held. **New story** sets them to 1. With none held, the sheet marks the **Damnation** as active.
- **Curse dice roll with you.** Held curse dice take the place of that many dice in every roll and are shown apart in chat with a red glow.
- **Altered outcomes.** The roll window has **Check for altered outcomes**. When it is ticked and a curse die shows a hit, a failure becomes a **cruel failure**, and a success with consequence or an extraordinary success becomes a **wicked success**.
- **Spells in curse dice.** A spell now has a Game. A Curseborne spell has a practice and spell group, a cost such as "Hold 3 curse dice" or "Bleed 1 curse die", attunements and its advances.
  - **Cast** checks you hold enough, bleeds the dice or marks the spell as held, and shows it in chat.
  - A held spell ends by itself when your curse dice drop below what it needs.
  - The item sheet only shows the fields of the spell's own game.
- **Paths:** write Lineage, Family or Role in a Path's category and the header picks it up.
- **The importer reads Curseborne spells:** an "Attunements:" line makes a Curseborne spell, with its cost, and everything under "ADVANCES" goes into its advances.
- **Momentum:** Curseborne sets no limit on the pool, like the Core Manual.

Not automated: gaining curse dice (click the dice), Lineage abilities, Curse Dice Tricks, clashes, cursebinding and rituals. The book's Lineages, Families, spells and adversaries are not pre-loaded; bring them in with the importer.

# v 0.1.6

**The Momentum pool, the Keystone refresh, and the At the Gates logo.**

- **A shared Momentum pool** sits in a small box at the bottom of the screen for everyone, with minus and plus buttons. Drag it by its label to move it; it stays where you leave it. The Gamemaster also gets a button that starts a new session with one point per player.
- **It keeps itself up to date:**
  - A player character's failed roll adds 1 Momentum straight away, and the chat card says so.
  - That card then offers **Disaster: +1 more** (when the roll had a Complication) and **Spend 2: success**. Buying off the failure takes back the point it added.
  - The roll window has **Momentum for Enhancement** (up to 3). It is only spent if the dice show a hit.
  - Using a technique pays its Momentum cost. With an empty pool the cost is waived and its Desperation effect is shown; with the pool at least half full its Readiness effect is shown.
- **Limits:** in an At the Gates world the pool holds at most twice the number of players; the Core Manual sets no limit. "Players at the table" in the system settings sets the number (the Storyguide counts); left at 0 it uses the number of users in the world.
- **Players can change the pool** as long as a Gamemaster is logged in. Turn off "Add Momentum on a failure" in the settings to run the pool by hand with the plus and minus buttons.
- **Keystone refresh:** a Keystone spell on cooldown shows a gem button that brings it back for free, once per session. A tag beside the cooldown buttons shows whether it is ready, and **Session** makes it ready again.
- **The At the Gates logo** from the book's character sheet replaces the lettering in the sheet header.
- `game.spu.momentum` gives macros the pool: `value`, `change(n)`, `spend(n)`, `newSession()`.

Not automated: the Bolster Trick and Momentum spent on story elements or evidence; use the plus and minus buttons.

# v 0.1.5

**At the Gates joins the system, with its own character sheet.** It is the first game line on top of the core rules, and it sets how the others will be added.

- **One system, several games.** Every character has a **Game** choice in its sheet header. Choosing At the Gates opens that character on the At the Gates sheet; choosing the Core Manual puts it back on the shared sheet. Nothing on the character is lost when you switch.
- **Played alone or together.** Configure Settings → System → **Game** sets the game new characters are made for. In a mixed world you can still give any character another game, and drag items from any game onto any character. Dice, Initiative, injuries, status effects, antagonists and the importer are shared by all of them.
- **The At the Gates sheet** follows the sheet in the book, in its violet:
  - *Character:* Skills, Attributes, Injuries, the **Soul** (Echelon dots and Energy, which holds 4 per Echelon), Pillar, Keystone, side job, advanced profession, Aspirations and Path advantages. The header shows the Profession, Heritage and Upbringing Paths.
  - *Arts & Magic:* techniques and spells.
  - *Paths & Gear, Contacts & Bonds, Biography:* as on the shared sheet.
- **Techniques** are a new item type: Art, prerequisites, cost, and the Readiness and Desperation effects. The speech-bubble button shows one in chat.
- **Spells** are a new item type: Pillar, Block, cooldown (Dynamic, Elevated or Iconic), the Echelon needed, and up to four advancements.
  - **Cast** shows the spell in chat with the advancements you have learned and puts it on cooldown.
  - **Refresh** spends 1 Energy to make it castable again, and tells you when Energy reaches half (Refreshed) or 0 (Inspired).
  - **Round / Scene / Session** end the cooldowns that last that long.
  - Spells from your Keystone Block are marked, and spells above your Echelon are dimmed.
- **Paths:** write Heritage, Upbringing or Profession in a Path's category and the At the Gates header picks it up.
- **Equipment** has a **Rank**.
- **On the shared sheet,** techniques and spells a character carries are listed under Paths & Gear, so a mixed character works there too.
- **The importer reads At the Gates entries.** A "Keywords: Elevated" line makes a Spell, with its Echelon and each dotted advancement in its own field; Readiness and Desperation lines make a Technique. Both are also in the "Read entries as" list.

Not automated yet: the shared Momentum pool (so Readiness and Desperation are yours to judge), the once-per-session free Keystone refresh, summoning, and the book's entries themselves, which you bring in with the importer. No Curseborne content is in yet; it will be added the same way, as its own game with its own sheet.

# v 0.1.4

**An importer, so you can bring in entries from the books you own.** Open it with the **Import** button at the top of the Items, Actors or Compendium Packs sidebar (Gamemaster only). It builds on the importer we made for Curseborne.

- **Three ways in: text, JSON and PDF.** Paste text, or load or drop a `.pdf`, `.txt`, `.md` or `.json` file. A PDF is read in your browser and is not uploaded anywhere.
- **It reads items.** An entry starts at a heading. The importer works out the type from the heading: `(• TO •••)` is an Edge with that rating, `(COMBAT)` or `(SOCIAL)` a Status Effect, `(MINOR TO MAJOR)` an Area Effect. Lines such as *Prerequisite:*, *Cost:* and *Tags:* fill the matching fields, and a line like "Name (2 hits): …" becomes its own Trick that names the entry it belongs to.
- **It reads antagonist stat blocks**, ready for the bestiaries of the other Storypath Ultra games. Each "Primary Pool:" line starts an antagonist; pools, Defense, Integrity, Injuries, Armor and Initiative fill the sheet, and its Qualities and Powers are added as items. Their rules text is filled in from a heading of the same name in the same text, from the world's items, or from the compendiums.
- **Nothing is created until you have checked it.** Read & Preview lists every entry. You can rename it, change its type or page, read its text, or untick it. **Edit as JSON** puts the whole preview in the text box for larger corrections.
- **You choose where it goes:** a world folder named after the book, an existing folder, or an unlocked compendium. Each entry gets the book and page as its Source.
- **Importing the same book twice does not make copies.** Entries that are already there are marked "Already imported" and skipped.
- **PDF options:** which pages to read, one or two columns, and a page number offset for when the PDF's page count and the printed page numbers differ.
- **JSON:** a single document, a list, or `{ "items": [...], "actors": [...] }`. Foundry's own Export Data files work.
- **The marked format** from `packs/_source` works too, for example `[edge] Name | p.7 | rating=3` followed by the text.

Reading a book's layout is guesswork, so always look through the preview. Scanned PDFs (pictures of pages) have no text to read; this version has no OCR. Two-column pages with boxes that span both columns can come out in the wrong order: set the page layout, or correct the text in the box before previewing.

# v 0.1.3

**The compendiums start here, with nine Tasty Bits.** Three compendiums sit in a **Storypath Ultra** folder: Items (276), Antagonists (7) and Tables (4).

- **Sorted by book, then by kind.** Each book has its own folder, and inside it one folder per kind: Area Effects, Edges, Equipment, Paths, Powers, Qualities, Rules, Status Effects, Tags and Tricks.
- **Every entry names its source.** Items and antagonists have a new **Source** field with the book and page, for example "Tasty Bit 02: Troublesome Traps, p.7".
- **What is in:**
  - *01 Massive Monsters* (27): the five giant templates, giant qualities and Tricks, the rampage threshold, three example giants, titanic-scale creatures and Tyrranicus.
  - *02 Troublesome Traps* (45): 17 trap tags, 13 trap elements, building and disarming traps, the Cat Burglar and Trap Master Edges.
  - *03 Shadows and Mirrors* (12): six twin Edges and three doppelgänger qualities.
  - *04 Lucha Libre* (13): the Lucha Libre Path and its Moves, Mexico City Rules, angelic and relic masks.
  - *05 Dangerous Environs* (32): two new area effects, expanded options for 21 more, eight status effects.
  - *06 Alien Civilizations Codex* (40): new tags, and each civilization's signature trait, gear and ships.
  - *07 Dead Crops* (6): the head farmers, the revenant LSU and the negotiation difficulties.
  - *09 More Magic* (78): the ways to pay for magic, the Magic Edge, 67 spell Tricks, and four rollable tables.
  - *10 Fighting With Style* (34): eight fighting-style Edges, maneuvers, and the Glow, Surge and Breathshaping powers.
- **The entries are short rules summaries**, written for quick reference at the table, with the page to read for the full text. They do not reproduce the books.
- **New item types:** Status Effect, Area Effect, Tag and Rule (for systems, templates and options). Equipment has a new kind, Vehicle. A Trick now says who can buy it under **Available to**, and has new categories for spells, maneuvers, wrestling Moves and large-scale combat.
- **Status effects on the character sheet.** The Traits tab has a Status effects list; drag one in from the compendium.
- **Antagonist sheet:** a Source field, and an **Initiative pool** field for stat blocks that print an Initiative different from the Desperation Pool. Left empty, Initiative is the Desperation Pool as before.
- **Antagonists in the compendium** carry their qualities and powers as items. Tyrranicus shows his Head segment on the sheet; the other segments are in his notes.
- **Building the packs.** The entries live as text in `packs/_source`, one file per book. `node tools/build-packs.mjs` turns them into the compendiums (run `npm install` once first).

Not automated: status effects, area effects and tags are reference entries and do not change any numbers yet.

# v 0.1.2

**New icons.** No rules changed.

- **Sheet icons** now come from **RPG-Awesome**: the tab icons, the add and delete controls, the Path Skill mark (a trail) and the Equipped toggle (a hand). Font Awesome is no longer used by the system's sheets.
- **Default pictures** for new characters, antagonists and items come from **Game-icons.net**: Path, Edge, Power, Trick, Weapon, Armor, Gear and Quality each have their own. A new piece of Equipment gets the picture for its kind. Documents made in 0.1.1 keep the picture they have.
- **From the Core Manual:** the book's ten-sided die marks everything that rolls and gives the chat card's dice their shape (grey for no hit, gold for a hit, blue for a double hit). The Storypath Ultra emblem sits in the corner of the character and antagonist sheets.
- **Licenses** for all of these are listed under Credits and licenses above and kept in the `LICENSES` folder.

# v 0.1.1

**The foundation.** A Foundry v14 system (checked against 14.369) with the Core Manual's character, antagonist, dice and items. No compendiums yet.

- **Character sheet.** Portrait, name and concept, with Defense, Integrity and Initiative beside them. Four tabs: Traits, Paths & Gear, Contacts & Bonds, Biography.
  - **Attributes** in the three Arenas (Mental, Physical, Social) and the **16 Skills**, all rated in dots. Click a dot to set the rating; click the current rating to lower it by one.
  - **Initiative** is worked out for you: the higher of Athletics + Cunning or Empathy + Dexterity (p.25).
  - **Injuries.** Seven boxes in the four Injury Levels: Bloodied, Wounded, Maimed and Near Death (p.45). Equipped armor adds its boxes in front of Bloodied.
  - **Aspirations** (two short-term, one long-term), **Experience** (total, spent, unspent), **contacts** (dots, tags, bond) and **bonds** (rating, positive or negative).
- **Rolling.** Click a Skill or an Attribute, then choose the other half of the pool, extra dice, Enhancement, Difficulty and Complication.
  - Dice of 8 or more are hits and a 10 is two hits; tick **Double 9s** when a power grants it (p.17).
  - Enhancement is added only when the dice show at least one hit (p.18).
  - The chat card shows every die and names the result: Failure, Success with consequence, Success or Extraordinary success, with the hits left for Complications and Tricks (pp.20–21).
  - A filled Injury Level adds its dice to actions that use a Path Skill: Bloodied 1, Wounded 2, Near Death 3 and +2 Enhancement (p.45). The roll window shows the bonus and lets you leave it out.
- **Paths** are items. A Path lists its Path Skills, and those Skills get a star on the sheet of the character that owns it. Mark one Path as the Major Path.
- **Other items:** Edge, Power, Trick, Equipment (weapon, armor or gear, with tags and Enhancement) and Quality. Drag them onto a sheet or use the + beside each list.
- **Antagonist sheet.** Primary, Secondary and Desperation pools that roll on a click, set Defense and Integrity, injuries and armor as boxes, and Initiative equal to the Desperation Pool (p.56).
- **Combat tracker.** Rolling initiative rolls the Initiative pool and counts hits. The dice formula `6d10spu` counts Storypath hits anywhere a formula is accepted, and `6d10spu9` counts double 9s.
- **Token bars** can show Injuries and Armor.

Not automated yet: the Momentum pool, spending hits on Tricks, Defense and Integrity actions, damage, status effects, area effects, Advantage, and spending Experience. The chat card says how much Momentum a failure adds; track the pool at the table for now.

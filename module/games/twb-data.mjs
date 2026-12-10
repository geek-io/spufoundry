/**
 * The World Below: the Kalm Events table (pp.158-162) and the Kaotic Retaliation tables (pp.241-243).
 * Each entry is a short summary of the rule in our own words; the page number points to the full text.
 */

/** [last roll of its range, class, name, page, what happens, on a Resist, on a Fail]. Disasters and setbacks are resisted. */
const EVENTS = [
  [1, "disaster", "Kaos Storm", 158, "Kaos rages outside the settlement.", "Until next Kalm, wielding Kaos nearby has +1 Enhancement and a Major Complication that causes a Major Kaotic Retaliation if not bought off.", "The same, permanently."],
  [2, "disaster", "Abyssal Incursion", 158, "Things from voidward storm the settlement.", "They destroy a Feature or abduct a Specialist (players choose).", "The settlement gains the Overstimulating area effect."],
  [3, "disaster", "Kaos Surge", 158, "Kaos boils up near the settlement.", "Until next Kalm, wielding Kaos nearby has +1 Enhancement and a Minor Complication that causes a Minor Kaotic Retaliation if not bought off.", "The same, permanently."],
  [4, "disaster", "Kaos Spike", 158, "Kaos peaks in and around the settlement.", "Until next Kalm, wielding Kaos nearby has +1 Enhancement and a Moderate Complication that causes a Major Kaotic Retaliation if not bought off.", "The same, permanently."],
  [5, "disaster", "Haemexii Assault", 158, "A haemexii army attacks the fortifications.", "Halve the settlement's injuries.", "Halve its injuries and lower Defense by 2."],
  [6, "disaster", "Invasion", 159, "Another settlement tries to take the territory by force.", "Lower Defense by 1.", "Lower Defense by 2."],
  [8, "disaster", "Rockfall/Collapse", 159, "Rock gives way above or below the settlement.", "Remove one Feature.", "Remove one Feature and one Industry."],
  [10, "disaster", "Flood", 159, "Water, or something worse, pours in.", "The food rots: characters start the next story with Slow-Acting Toxin.", "As Resist, and roll to resist the Disease event as well."],
  [12, "disaster", "Swarms", 159, "Insects boil through, feeding and laying eggs.", "The swarm destroys one Feature.", "As Resist, and halve the settlement's injuries."],
  [14, "disaster", "Dragon", 159, "A dragon lairs nearby.", "A one-off tithe: reduce primary dice pools by 1 until next Kalm.", "The tithe and the reduction last as long as the dragon stays."],
  [16, "disaster", "Cave-In", 159, "Part of the home cave falls in.", "Add an environmental hazard (Hazards table, p.376).", "As Resist, and lose one Feature or trade route."],
  [18, "disaster", "Tragedy", 160, "A natural disaster seals off the cavern.", "The settlement loses all its trade routes.", "As Resist, and it loses 2 injuries."],
  [20, "disaster", "Surface-Touched", 160, "One of the surface-touched preaches to the community.", "Attitudes toward the community shift one step negative until next Kalm.", "The next Kalm Aspiration must be to remove the surface-touched; until then lose 1 die from the dice pools at the start of each Kalm."],
  [22, "disaster", "Inquisitor", 160, "A Temple inquisitor arrives hunting heretics.", "They pass through, but leave a spy behind.", "A frenzy of accusations: halve the settlement's injuries."],
  [25, "setback", "Klo'tha Infiltrator", 160, "A klo'tha hides in the community wearing someone's face.", "Lose 1 injury before it is driven out.", "It is not found: lose 1 injury each Kalm until a Development drives it out."],
  [29, "setback", "Famine", 160, "Deprivation from a poor harvest, bad hunting or fouled water.", "Characters start the next story Deprived, with no food or water.", "As Resist, and primary and secondary pools are 1 lower until food is found or Bountiful Harvest occurs."],
  [33, "setback", "Disease", 160, "A plague ravages the settlement.", "It burns out: lose 2 injuries.", "It lingers: lose 1 injury now and 1 each Kalm until a cure is Developed."],
  [37, "setback", "Raiders", 160, "Monsters or raiders steal goods and people.", "Lower Defense by 1.", "As Resist, and every character starts the next story with something or someone lost."],
  [41, "setback", "Feud", 160, "The community splits into factions.", "Some leave: lose 1 injury.", "As Resist, and one primary pool becomes a secondary pool."],
  [45, "setback", "Cabin Fever", 160, "Someone cracks under confinement.", "Characters start the next adventure with Guilty.", "As Resist, and the settlement loses 1 injury."],
  [48, "setback", "A Stranger", 160, "An outsider arrives with a dangerous agenda.", "One character, chosen at random, starts the next story with something or someone lost.", "As Resist, and the settlement turns hostile to the characters."],
  [51, "setback", "Grief", 160, "The community loses someone special.", "Kalm Developments are +1 Difficulty this season.", "As Resist, and the dead leave the characters a dangerous request."],
  [54, "setback", "Scarcity", 160, "One of the main industries is curtailed.", "One Industry is lost until the next Kalm.", "One Industry is lost for as long as the community stays here."],
  [57, "setback", "Mutations", 161, "Dialectics in the community manifest in disturbing ways.", "The mutants are driven out and a Specialist is lost.", "As Resist, and a community of mutants with a grudge settles nearby."],
  [60, "setback", "Strange Harvest", 161, "Plentiful food with strange effects.", "Work of Art is the only Development possible this season.", "No Development can progress this season."],
  [63, "setback", "Bad Omens", 161, "The wise see ill fortune ahead.", "It comes to pass in the next adventure: the character with the lowest Composure is Stunned when it does.", "As Resist, and subtract 10 from the next Kalm Event roll."],
  [66, "success", "Quiet", 161, "Nothing noteworthy happens.", "Add 1 hit to rolls that advance Developments, or all characters start the next story Refreshed.", ""],
  [69, "success", "Wedding", 161, "A marriage ends feuds and brings joy.", "The settlement uses its primary dice pool for its next roll.", ""],
  [72, "success", "A Newcomer", 161, "An outsider arrives with useful skills.", "Add a Specialist of the players' choice.", ""],
  [75, "success", "Good Omens", 161, "The wise see good signs everywhere.", "Characters start the next story Inspired, toward an action the group agrees on.", ""],
  [78, "success", "A Gift", 162, "A visitor or trader brings something useful.", "Advance a Development by 1 breakthrough, or gain a piece of equipment with two tags.", ""],
  [81, "success", "Festival", 162, "The community finds reason to celebrate.", "Characters start the next story Refreshed, with 1 Social Advantage among their own people until next Kalm.", ""],
  [84, "success", "Bountiful Harvest", 162, "The settlement produces more than it needs.", "Characters carry the surplus: 1 Social Advantage with one group they trade with.", ""],
  [87, "success", "Descent", 162, "The settlement subsides into a lower layer, for the better.", "Replace one of the community's Industries.", ""],
  [90, "success", "Discovery", 159, "Listed in the table; the book gives it no entry of its own.", "The Storyguide decides what is found.", ""],
  [93, "success", "Refugees", 162, "Exiles ask to join, bringing their traditions and assets.", "Add a Special trait to the settlement.", ""],
  [96, "success", "Spared", 162, "A disaster destroys the neighbours but not this community.", "Gain a trade route, a new Industry, or room to expand.", ""],
  [99, "success", "Rare Talent", 162, "A young person shows a gift for one of the Wisdoms.", "Kalm rituals are 1 lower in Difficulty (minimum 0); a character of that Wisdom may forge a bond with them.", ""],
  [100, "success", "A Miracle", 162, "An unimaginable blessing, its price not yet due.", "Restore one permanent loss: injuries, a Specialist, a Feature or a trade route.", ""]
];

export const KALM_EVENTS = EVENTS.map(([max, kind, name, page, summary, resist, fail], index) => ({ index, max, kind, name, page, summary, resist, fail }));

/** The row a d100 roll lands on (00 counts as 100). */
export const kalmRow = roll => KALM_EVENTS.findIndex(e => roll <= e.max);

/** Results 1 to 20 for each severity. 1 can only be reached by a power that changes the result. */
export const RETALIATIONS = {
  1: { page: 241, results: [
    ["Kaotic Void", "No Retaliation occurs."],
    ["Whispers", "The World Below warns or goads you, accurately, about what waits in the tunnels around you."],
    ["Tremor", "Everyone within Medium range of the caster has +1 Difficulty on physical actions."],
    ["Darkness", "All light goes out: the Darkness area effect."],
    ["Overgrown", "Fungus surges up: the Overgrowth area effect."],
    ["Crowded", "Harmless, irritating creatures flood in: the Crowded area effect."],
    ["Thirsty", "The caster gains the Deprived status effect."],
    ["Precipitation", "A chunk of Kaos rock forms somewhere within Medium range, for anyone to collect."],
    ["Flames", "Scattered fires: the On Fire (Minor) area effect."],
    ["Inspiring Burst", "The target gains 1 Power Advantage on their next action."],
    ["Strengthen Bonds", "Bonds between the caster and anyone within Short range rise by 1 (maximum 5)."],
    ["Weaken Bonds", "Bonds between the caster and anyone within Short range fall by 1."],
    ["Befuddled", "The caster is Dazed."],
    ["Bushwhacked", "The caster is Stunned."],
    ["Into Flame", "The caster is Burning."],
    ["Shaken Will", "The caster is Crestfallen."],
    ["Elemental Transfer", "One tag on the caster's weapon is replaced by Electrified, Flaming or Freezing."],
    ["Rejuvenated", "The caster is Refreshed."],
    ["Pestilence", "A hostile grub swarm appears at the edge of Medium range."],
    ["Kaotic Blessing", "A crystal of pure Kaos appears in the caster's hand; it counts as a Kaos rock."]
  ] },
  2: { page: 242, results: [
    ["Kaotic Void", "No Retaliation occurs."],
    ["Choking Gas", "The air turns unbreathable: the Suffocating area effect."],
    ["Bonfire", "Large fires: the On Fire (Moderate) area effect."],
    ["Towering Pillar", "Rock lifts the caster and anyone within Short range high up: Vertiginous, and they must climb down."],
    ["Sudden Outcrops", "Slabs and toadstools fill the area: the Fortified area effect."],
    ["Rapid Decay", "Objects age in moments: the Ruined area effect."],
    ["Closing In", "The cavern walls are suddenly nearer: the Tight area effect."],
    ["Tremblor", "Everyone within Medium range of the caster has +2 Difficulty on physical actions."],
    ["Increase Ambient Kaos", "The Kaos level within Long range rises as if one stratum deeper."],
    ["Hostile Summons", "A portal within Short range lets out creatures equal in number to the Skill used; roll 1d10 for their template."],
    ["Reduce Ambient Kaos", "The Kaos level within Long range drops as if one stratum higher. At the Well, roll a Major Retaliation instead."],
    ["Sudden Hunger", "The caster is Deprived."],
    ["Drained", "The caster gains the Exposure status effect."],
    ["Frozen Solid", "The caster is cased in ice: Petrified."],
    ["Nobody Trusts You", "The caster gains the Fabulist status effect."],
    ["Labyrinthine", "The tunnels shift: maps of the area out to Long range give no Enhancement."],
    ["Elemental Gift", "The caster's weapon gains Electrified, Flaming or Freezing on top of its tags."],
    ["Venture Forth", "The caster is Inspired."],
    ["Horde", "A hostile biting horde swarm appears at the edge of Medium range."],
    ["Kaotic Blessing", "The caster's weapon gains Kaos Touched; if it has it already, that becomes Abyssal."]
  ] },
  3: { page: 243, results: [
    ["Kaotic Void", "No Retaliation occurs."],
    ["Sorcery Surge", "Your foes gain 1 Power Advantage over you and your bondmates for the rest of the scene."],
    ["Gate", "A gateway carries you and anyone within Short range to a place at Extreme range."],
    ["Conflagration", "The cavern fills with fire: the On Fire (Major) area effect."],
    ["Freezing", "Sudden cold: the Extreme Temperature (Cold) area effect."],
    ["Baking", "Searing heat: the Extreme Temperature (Heat) area effect."],
    ["Torrent", "Liquid pours in: the Flooding area effect."],
    ["Phase Shift", "The stone underfoot turns to jelly: the Sinking area effect."],
    ["Flooded", "The cavern fills in an instant: the Underwater area effect."],
    ["Quake", "Everyone in the area has +3 Difficulty on physical actions."],
    ["Empowered", "You and your bondmates gain 2 Advantage in one field of your choice for the rest of the scene."],
    ["Backlash", "It strikes the caster's home instead: the caster is Disgraced."],
    ["Poisoned", "The caster gains the Fast-Acting Toxin status effect."],
    ["Kaos Addled", "The caster is Kaos Warped."],
    ["Diseased", "The caster is Infected."],
    ["Encroaching Dream", "The Obscura rolls in out to Long range, with its dreamlike inhabitants."],
    ["Theft", "The caster's weapon loses all its tags."],
    ["Empowered", "The caster is Flush with Kaos."],
    ["Bugs That Cut", "A hostile razorwing swarm appears at the edge of Medium range."],
    ["Abyssal Contamination", "The caster's weapon gains Abyssal; if it has it already, two other items corrode to uselessness."]
  ] }
};

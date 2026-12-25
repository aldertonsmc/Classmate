// Builds the clue questions for one animal. Every clue gives evidence the child can reason from;
// the answer is never just stated.
import { ANIMALS, inHabitat, ADAPT_WHY, TRACK_PIC } from "./data.js";
import { SIGNS, WATCH } from "./art.js";

const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const VERT = ["mammal", "bird", "reptile", "amphibian", "fish"];
const isVert = (a) => VERT.includes(a.group);
const inSea = (a) => a.hab === "reef";
const SOFT = ["mollusc", "jellyfish", "echinoderm"];

// build a question from the right answer and the full option list
function make(id, q, clue, right, all, why, tag, n = 3, pic = "magnify") {
  const others = shuffle(all.filter((o) => o !== right)).slice(0, n - 1);
  const opts = shuffle([right, ...others]);
  return { id, q, clue, opts, a: opts.indexOf(right), why, tag, pic };
}

const GROUP_NAME = { mammal: "A mammal", bird: "A bird", reptile: "A reptile", amphibian: "An amphibian", fish: "A fish", insect: "An insect", crustacean: "A crustacean", mollusc: "A mollusc" };
const GROUP_WHY = {
  mammal: "Mammals have fur or hair, breathe air and feed their young on milk.",
  bird: "Birds have feathers, a beak and two wings, and lay eggs with hard shells.",
  reptile: "Reptiles have dry scaly skin, breathe air and lay their eggs on land.",
  amphibian: "Amphibians have damp skin. They start life in water with gills, then grow lungs.",
  fish: "Fish live in water, breathe with gills and swim with fins.",
  insect: "Insects have six legs, three body parts and a hard outer skeleton.",
  crustacean: "Crustaceans such as crabs, lobsters and shrimps have a hard shell and jointed legs.",
  mollusc: "Molluscs have soft bodies. Snails, slugs, squid and octopuses are all molluscs.",
};

// What each furry animal leaves behind, and what its young are doing: a clue that belongs to that animal alone.
const COAT = {
  red_deer_stag: ["Coarse red-brown hairs are caught on the bark where something has rubbed its neck.", "fur"], deer_doe: ["Short, neat brown hairs are snagged on a bramble, low down.", "fur"], red_fox: ["A wisp of fluffy orange hair hangs on the wire by the path.", "fur"], wolf: ["Thick grey hair, soft underneath and rough on top, is stuck to a thorn.", "greyfur"], brown_bear: ["Long shaggy hairs are stuck in the sap of a pine tree, higher than your head.", "darkfur"],
  lion: ["Sandy hairs, some short and some very long and dark, lie where something slept.", "fur"], giraffe: ["Short smooth hairs in cream and brown are stuck to a thorn, high in a tree.", "fur"], zebra: ["Short stiff hairs lie in the dust. Some are black and some are white.", "greyfur"], tiger: ["Orange hairs and black hairs are caught in the same claw scratch.", "fur"], panda: ["Thick, oily hairs, some black and some white, are caught between the bamboo stems.", "darkfur"], polar_bear: ["A see-through hair, hollow like a straw, is frozen to the snow.", "whitefur"], sea_lion: ["Very thick, soft brown hairs are stuck to the wet rock.", "darkfur"],
};
const MILK = {
  red_deer_stag: "A calf with pale spots lies hidden in the bracken, waiting for its mother to come back and feed it.", deer_doe: "Spotted twins are lying still in the ferns. Their mother comes back to feed them milk.", red_fox: "Four little ones are play-fighting outside a burrow, then run to their mother for milk.", wolf: "Blind, furry pups are curled up in a den, drinking their mother's milk.", brown_bear: "Two cubs were born in the winter den. They drink milk until they are strong enough to follow.",
  lion: "Several mothers lie in the shade, letting each other's cubs drink their milk.", elephant: "A baby as heavy as a grown-up person reaches up to drink its mother's milk.", giraffe: "A newborn, already as tall as a grown-up, stands up and looks for its mother's milk.", zebra: "A long-legged foal gets up minutes after it is born and begins to drink milk.", tiger: "Three cubs are hidden in a thicket, waiting for their mother and her milk.", panda: "A pink baby no heavier than an apple is held against its mother's chest to feed.", polar_bear: "Tiny cubs are born in a den under the snow and grow fat on creamy milk.", sea_lion: "A black pup calls out, and its mother finds it by its voice and lets it feed.",
};

// Body plans differ even inside one group, so the clues about bones are written for the kind of animal in front of you.
const WHALES = ["dolphin", "whale", "orca"], RAYS = ["shark", "manta_ray"];
const kindOf = (a) => (WHALES.includes(a.id) ? "whale" : RAYS.includes(a.id) ? a.id : a.id === "sea_turtle" ? "turtle" : a.group);
const SPINE = {
  mammal: ["When it turns, its body bends along a line of bones running down its back.", "You can make out a ridge down the middle of its back where the bones show through."],
  whale: ["Its tail beats up and down, joined to a long row of bones in its back."], bird: ["Its bendy neck is a chain of small bones that carries on down its back."],
  reptile: ["As it moves, its body bends from side to side along a line of bones."], turtle: ["Under its shell a line of bones runs from its neck to its tail."],
  amphibian: ["When it crouches, you can see the bumps of a spine under its skin."], fish: ["It swims by bending from side to side along a row of small bones."],
  shark: ["It swims by bending from side to side along a springy spine."], manta_ray: ["A springy spine runs from its head down into its long thin tail."],
};
const FRAME = {
  mammal: ["Old bones lie here, left by another of its kind. Muscle and skin once covered every one."], whale: ["Smooth skin covers it. Inside each flipper are bones like the ones in your hand."],
  bird: ["Its wings fold up at the joints, where bones meet under the feathers."], reptile: ["Old bones lie here, left by another of its kind. Muscle and scaly skin once covered every one."],
  turtle: ["Its flippers move at the shoulder, where bones meet inside its body. Even its shell is joined to its ribs."], amphibian: ["Its long legs fold up at the joints, where bones meet under the skin."],
  fish: ["Its fins are held open by thin bones, like the ribs of an umbrella."], shark: ["Its skin bends as it turns, yet its body always springs back to the same shape."], manta_ray: ["Its wide wings bend with every beat, yet they always spring back to the same shape."],
};

// A crab or an insect outgrows its hard case and climbs out of it. The empty case is the evidence.
const MOULT = (a) => (a.group === "insect" ? "It has left its old skin behind. The empty skin is stiff, and still has the shape of every leg." : "It has left its old suit behind. The empty suit is hard and hollow, and every leg and claw is still there.");

const Q = {
  backbone(a) {
    const yes = isVert(a);
    const clue = yes ? pick(SPINE[kindOf(a)])
      : a.group === "echinoderm" ? "Its five arms can bend any way they like. No spine runs through them."
      : SOFT.includes(a.group)
        ? pick(["It can bend in any direction, and every part of it squashes.", "It squashes almost flat, then swells out again, like a bag of water."])
        : MOULT(a);
    const opts = ["Yes, it has a backbone", "No, it has no backbone"];
    return { id: "backbone", q: "Does it have a backbone?", clue, opts, a: yes ? 0 : 1, pic: yes ? "spine" : a.group === "echinoderm" ? "bend" : SOFT.includes(a.group) ? "squash" : a.group === "insect" ? "case" : "shell", tag: yes ? "Vertebrate" : "Invertebrate",
      why: yes ? "Animals with a backbone are called vertebrates." : "Animals without a backbone are called invertebrates." };
  },
  skeleton(a) {
    if (a.group === "echinoderm") return Q.backbone(a);
    const v = isVert(a) ? 0 : SOFT.includes(a.group) ? 2 : 1;
    const clue = v === 0 ? pick(FRAME[kindOf(a)]) : v === 1
      ? MOULT(a)
      : pick(["It squashes almost flat, then swells out again, like a bag of water.", "Its body changes shape every time it moves. It never keeps the same outline."]);
    const opts = ["Inside its body", "On the outside, like armour", "It has no hard skeleton"];
    return { id: "skeleton", q: "Where is its skeleton?", clue, opts, a: v, pic: [["mammal", "reptile"].includes(kindOf(a)) ? "bone" : "spine", a.group === "insect" ? "case" : "shell", "squash"][v], tag: ["Skeleton inside", "Skeleton outside", "No skeleton"][v],
      why: [RAYS.includes(a.id) ? "Sharks and rays have a skeleton inside too. It is made of bendy cartilage, like your ears." : "A skeleton inside the body supports it, protects it and gives muscles something to pull on.", "A skeleton on the outside is called an exoskeleton. It protects the soft body inside.", "Some animals have no hard skeleton. Water inside their soft bodies holds their shape."][v] };
  },
  cover(a) {
    const where = inSea(a) ? "the coral" : a.hab === "polar" ? "the ice" : "a twig";
    const names = { fur: "Fur or hair", feathers: "Feathers", dryscales: "Dry scales", wetscales: "Wet, slippery scales", shell: "A hard outer shell", softbody: "Soft skin with no shell", spiny: "Tough, spiny skin", rough: "Rough skin, like sandpaper" };
    let right = names[a.cover], clue;
    if (a.cover === "skin") { right = a.group === "amphibian" ? "Smooth damp skin" : "Thick bare skin"; }
    clue = a.cover === "fur" && COAT[a.id] ? COAT[a.id][0] : {
      fur: `A tuft of soft hair is caught on ${where}.`,
      feathers: `Something light drifts down and settles on ${where === "a twig" ? "the ground" : where}. It has a stiff shaft with soft fringes either side.`,
      dryscales: a.id === "sea_turtle" ? "Its head and flippers are covered in neat plates of dry, waterproof skin." : "It has rubbed off some old skin. It feels like paper and is made of hundreds of tiny plates.",
      rough: "Its skin looks smooth, but it would scrape your hand if you stroked it the wrong way.",
      wetscales: "Rows of tiny shiny plates flash as it turns in the light.",
      shell: a.group === "insect" ? "It lands with a tiny click, and the light glints off its back." : "It taps against the rock like a fingernail.",
      softbody: a.id === "jellyfish" ? "The light shines right through it, and it wobbles like a pudding." : "It squeezes through a gap far smaller than itself, and leaves nothing rough or hard behind.",
      spiny: "Something has bitten a piece off it. The skin on the piece is rough, with small hard bumps all over.",
      skin: a.group === "amphibian" ? "The leaf it sat on is left wet and shiny. There is no hair on it, and nothing flaky." : a.hab === "reef" ? "It feels like wet rubber, and there is not a single scale on it." : "It has rubbed against a tree. It has left dried mud, and a print of deep wrinkles.",
    }[a.cover];
    const all = [...Object.values(names), "Smooth damp skin", "Thick bare skin"];
    // an answer that is also true of this animal is never offered as a wrong one
    const alsoTrue = { sea_turtle: [names.shell], butterfly: [names.dryscales, names.wetscales], elephant: [names.fur] }[a.id] || [];
    const pool = all.filter((o) => o === right || (!alsoTrue.includes(o) && !(right.includes("skin") && o.includes("skin"))));
    const whyBy = { fur: "Only mammals have fur or hair. It traps warm air next to the skin.", feathers: "Only birds have feathers. They keep a bird warm and dry and help most birds fly.", dryscales: "Reptiles have dry, waterproof scales that stop them drying out.", rough: "Sharks and rays are covered in thousands of tiny points shaped like teeth. They help water slide past.", wetscales: "Most fish are covered in overlapping scales with a slimy coat that helps them slip through water.", shell: "A hard outer shell is a skeleton on the outside. It protects the soft body inside.", softbody: "Soft-bodied animals have no shell or bones. They must stay wet.", spiny: "Starfish and sea urchins have tough skin with hard plates and spines just underneath.", skin: a.group === "amphibian" ? "Amphibians breathe partly through their damp skin, so it must never dry out." : "Some big mammals have almost no hair. Thick skin or a layer of fat protects them instead." };
    return make("cover", "What covers its body?", clue, right, pool, whyBy[a.cover], right, 3, { fur: COAT[a.id] ? COAT[a.id][1] : "fur", feathers: ["penguin", "seagull"].includes(a.id) ? "whitefeather" : "feather", dryscales: "scale", wetscales: "fishscale", rough: "hide", shell: a.group === "insect" ? "legs6" : "shell", softbody: a.id === "jellyfish" ? "glow" : "crack", spiny: "spiny", skin: a.group === "amphibian" ? "damp" : "hide" }[a.cover]);
  },
  diet(a, year) {
    const o = year >= 4 ? ["A herbivore: it eats only plants", "A carnivore: it eats other animals", "An omnivore: it eats plants and animals"] : ["Only plants", "Other animals", "Both plants and animals"];
    const i = { herbivore: 0, carnivore: 1, omnivore: 2 }[a.diet];
    return { id: "diet", q: year >= 4 ? "What kind of feeder is it?" : "What does it eat?", clue: `It has been feeding on ${a.eats}.`, opts: o, a: i, pic: MEAL[a.id] || ["nibbled", "bone", "boneberry"][i],
      tag: a.diet[0].toUpperCase() + a.diet.slice(1),
      why: ["A herbivore eats only plants. Animals cannot make their own food, so they must eat.", "A carnivore gets its nutrition by eating other animals.", "An omnivore eats both plants and animals."][i] };
  },
  group(a, year) {
    if (!GROUP_NAME[a.group] || (year < 6 && (a.group === "crustacean" || a.group === "mollusc"))) return null;
    const seaMammal = a.group === "mammal" && inSea(a);
    const clue = seaMammal ? "It swims like a fish, but it comes up to breathe air, and its calf drinks its mother's milk."
      : { mammal: MILK[a.id],
          bird: a.id === "penguin" ? "It has a beak and two stiff wings, and it keeps a hard-shelled egg warm on its feet." : "It has a beak, two legs and two wings, and it lays eggs with hard shells.",
          reptile: a.id === "gecko" ? "It has dry scaly skin, breathes air and sticks its hard white eggs to the bark of a tree." : "It has dry scaly skin, breathes air and buries its eggs on land.",
          amphibian: "Its young live in water and breathe with gills. The adults breathe air and have damp skin.",
          fish: a.id === "shark" ? "It has fins and a tail, and five slits on each side of its head that water flows out of." : a.id === "manta_ray" ? "It has wide fins and a tail, and slits underneath that water flows out of." : "It has fins and a tail, and a flap behind each eye that opens and closes as water flows through.",
          insect: "It has six legs, three parts to its body and a pair of feelers on its head.",
          crustacean: "It has ten jointed legs, two of them claws, and a hard shell it sheds as it grows.",
          mollusc: "It has a soft body with no bones or shell, and eight arms lined with suckers. Snails and squid are its relatives." }[a.group];
    const all = isVert(a) ? VERT.map((g) => GROUP_NAME[g]) : a.group === "insect" ? ["An insect", "A bird", "A reptile", "A crustacean"] : ["A crustacean", "A mollusc", "An insect", "A fish"];
    return make("group", "Which group does it belong to?", clue, GROUP_NAME[a.group], all, GROUP_WHY[a.group], GROUP_NAME[a.group].replace(/^An? /, "").replace(/^./, (c) => c.toUpperCase()), 3, { mammal: "milk", bird: "beak", reptile: "scale", amphibian: "tadpoles", fish: "fin", insect: "legs6", crustacean: "claw", mollusc: "arms" }[a.group]);
  },
  // the same group, asked the other way round: which other animal belongs with it?
  kin(a) {
    if (!GROUP_NAME[a.group]) return null;
    const kin = ANIMALS.filter((b) => b.group === a.group && b.hab !== a.hab && b.name !== a.name); if (!kin.length) return null;
    const right = pick(kin), others = shuffle(ANIMALS.filter((b) => b.group !== a.group && b.hab !== a.hab)).filter((b, i, l) => l.findIndex((c) => c.group === b.group) === i).slice(0, 2);
    const base = Q.group(a, 6); if (!base) return null;
    const g = GROUP_NAME[a.group].replace(/^An? /, "");
    return make("kin", "Which of these belongs to the same group?", base.clue, right.name, [right, ...others].map((b) => b.name), `Both are ${g}s. ${GROUP_WHY[a.group]}`, g.replace(/^./, (c) => c.toUpperCase()), 3, base.pic);
  },
  teeth(a) {
    if (a.group !== "mammal" || inSea(a) || a.hab === "polar") return null;
    const i = { herbivore: 0, carnivore: 1, omnivore: 2 }[a.diet];
    const clue = ["An old jawbone lies here. The back teeth are wide and flat, with ridges like a washboard.", "An old jawbone lies here. Four long pointed teeth stand at the front, and the back ones are sharp-edged like scissors.", "An old jawbone lies here. It has pointed teeth at the front and flat, bumpy ones at the back."][i];
    return { id: "teeth", q: "What do its teeth tell you?", clue, opts: ["It grinds up tough plants", "It grips and slices meat", "It can eat both plants and meat"], a: i, pic: ["flatteeth", "meatteeth", "bothteeth"][i], tag: ["Grinding teeth", "Tearing teeth", "Mixed teeth"][i],
      why: ["Wide flat teeth, called molars, grind leaves and grass.", "Long pointed teeth, called canines, grip and tear meat.", "Pointed canines tear meat and flat molars grind plants, so it can eat both."][i] };
  },
  // two clues at once: neither is enough alone, so the player has to rule groups out
  two(a) {
    const t = TWO[a.id] || TWO[kindOf(a)]; if (!t) return null;
    const name = GROUP_NAME[a.group],
      near = t.not.map((n) => GROUP_NAME[n] || n), opts = shuffle([name, ...near]);
    return { id: "two", q: "Only one group fits both clues. Which?", clue: t.clue, opts, a: opts.indexOf(name), why: t.why, tag: name.replace(/^An? /, "").replace(/^./, (c) => c.toUpperCase()), pic: TWO_PIC[a.id] || (a.group === "mammal" && COAT[a.id] ? COAT[a.id][1] : TWO_PIC[kindOf(a)]) };
  },
  young(a) {
    const opts = ["It is born live", "It hatches from an egg, and its body plan stays the same", "It hatches from an egg, then changes shape completely"];
    const i = { live: 0, egg: 1, meta: 2 }[a.young];
    if (i === undefined) return null;
    const clue = YOUNG[a.id] || (inSea(a) ? "A calf slides out into the water, and its mother nudges it up for its first breath." : "Its mother is licking it dry. It is only minutes old, and it is already trying to stand or feed.");
    return { id: "young", q: "How does its life begin?", clue, opts, a: i, pic: a.young === "live" ? "milk" : a.young === "egg" ? (a.id === "penguin" ? "oneegg" : a.id === "gecko" ? "barkeggs" : "nest") : a.group === "amphibian" ? "tadpoles" : a.id === "butterfly" ? "grub" : "nymph", tag: ["Born live", "Hatches from an egg", "Changes shape"][i],
      why: ["Mammals, and a few fish such as sharks, give birth to live young.", "Birds and most reptiles hatch from eggs. The young grow bigger, but they keep the same number of legs, wings or flippers.", "Changing shape as it grows is called metamorphosis. Frogs, butterflies and dragonflies all do it."][i] };
  },
  breath(a) {
    if (!["lungs", "gills", "air"].includes(a.breath)) return null;
    const opts = ["With lungs: it breathes air", "With gills: it takes oxygen from the water", "Through tiny holes along its body"];
    const i = { lungs: 0, gills: 1, air: 2 }[a.breath];
    const clue = a.breath === "lungs" ? (inSea(a) ? "Every few minutes it swims up to the surface, then dives again." : pick(["You can see its sides rise and fall, and hear it sniff the air.", "Its breath comes in little puffs you can hear."]))
      : a.breath === "air" ? "It has no nose, and its mouth is only for feeding. Watch its sides: they pump in and out."
      : { shark: "It has no need to come up for air. Water goes in at its mouth and out through slits on its sides.", manta_ray: "It has no need to come up for air. Water goes in at its mouth and out through slits underneath.", crab_animated: "It stays under water for hours and never needs to come up for air.", octopus: "It draws water into its body, then squirts it out again. It never comes up for air." }[a.id] || "It never needs to come up for air. Water goes in at its mouth and out behind its head.";
    return { id: "breath", q: "How does it breathe?", clue, opts, a: i, pic: ["puff", "bubbles", "holes"][i], tag: ["Lungs", "Gills", "Air holes"][i],
      why: ["Mammals, birds and reptiles all breathe air with lungs, even the ones that live in the sea.", "Gills take oxygen straight out of the water.", "Insects have no lungs. Air goes in through tiny holes called spiracles."][i] };
  },
  role(a) {
    if (!["predator", "prey", "both"].includes(a.role)) return null;
    const opts = ["A predator: it hunts, and nothing here hunts it", "Prey: it eats plants and is hunted", "Both: it hunts, and it is hunted"];
    const i = { predator: 0, prey: 1, both: 2 }[a.role];
    const clue = [`It has been eating ${a.eats}. It rests out in the open, and everything else keeps well away.`, `It has been eating ${a.eats}. Every few seconds it stops and looks all round.`, `It has been eating ${a.eats}. ${a.id === "jellyfish" ? "Something has taken a bite out of its edge." : a.id === "starfish" ? "One arm is short: something has bitten the end off." : "When something bigger comes near, it hides or flees."}`][i];
    return { id: "role", q: "Where does it fit in a food chain?", clue, opts, a: i, pic: MEAL[a.id] || ["bone", "nibbled", "bone"][i], tag: ["Predator", "Prey", "Predator and prey"][i],
      why: ["A predator hunts other animals. The one at the very top of a chain is the top predator.", "Prey animals are eaten by predators. Many are plant eaters with sharp senses.", "Animals in the middle of a food chain are both predator and prey."][i] };
  },
};

// What is left over from each animal's meal, drawn to match the words.
const MEAL = {
  red_fox: "boneberry", brown_bear: "boneberry", owl: "bone", frog_static: "bugwings", dragonfly: "bugwings", dragonfly_red: "bugwings", butterfly: "bloom", crocodile: "fishbone", clownfish: "weed", blue_tang: "weed", lionfish: "fishbone",
  shark: "fishbone", manta_ray: "plankton", sea_turtle: "weed", octopus: "shells", crab_animated: "shells", jellyfish: "plankton", starfish: "clam", dolphin: "fishbone", whale: "krill", orca: "fishbone", panda: "bamboo", frog: "bugwings", gecko: "wingbloom", penguin: "fishbone", sea_lion: "fishbone", seagull: "fishbone",
};
const YOUNG = {
  owl: "White eggs lie on a bare ledge. One has cracked, and a chick with a beak and two tiny wings is climbing out.", penguin: "One big egg rests on a grown-up's feet, off the ice. A tiny beak is tapping its way out.", seagull: "Speckled eggs lie in a hollow. One has cracked, and a fluffy chick with two small wings is climbing out.",
  crocodile: "Eggs are buried in a warm heap of sand. A hatchling with four legs and a long tail is climbing out.", sea_turtle: "Hatchlings are digging up out of the sand. Each already has four flippers.", gecko: "Hard white eggs are stuck to the bark. One has cracked, and a hatchling with four legs and a tail is climbing out.",
  frog_static: "In the water are wriggling young with tails and no legs. A few are just starting to grow legs.", frog: "Jelly eggs hang on a leaf over a pool. Below, wriggling young with tails and no legs are swimming.",
  dragonfly: "Under the water crawls a young one with no wings. It looks nothing like the adult.", dragonfly_red: "Under the water crawls a young one with no wings. It looks nothing like the adult.", butterfly: "A long green young one is munching a leaf. It has no wings and looks nothing like the adult.",
  shark: "A pup swims away from its mother, only minutes old and already able to hunt.", manta_ray: "A pup rolled up like a pancake slides out of its mother and spreads its fins.",
};
const WARM = "Only birds and mammals are warm-blooded.";
const TWO_PIC = { mammal: "paw", elephant: "hide", whale: "fin", bird: "nest", penguin: "oneegg", reptile: "shed", turtle: "drag", amphibian: "jelly", fish: "fishscale", shark: "fin", manta_ray: "shadow", insect: "legs6", crustacean: "claw", mollusc: "arms" };
const TWO = {
  mammal: { clue: "It is warm-blooded. There is not one feather on it.", not: ["bird", "reptile"], why: `${WARM} Every bird has feathers, so this must be a mammal.` },
  whale: { clue: "It has fins and never leaves the water. It is warm-blooded and has no gills.", not: ["fish", "reptile"], why: "It looks like a fish, but fish have gills and nearly all are cold-blooded. This is a mammal that lives in the sea." },
  bird: { clue: "It is warm-blooded. It lays eggs with hard shells.", not: ["mammal", "reptile"], why: `${WARM} Almost no mammal lays eggs, so this must be a bird.` },
  penguin: { clue: "It is warm-blooded and lays an egg. It swims, but it can never fly.", not: ["mammal", "fish"], why: "Flying is not what makes a bird. It is warm-blooded, lays eggs and has feathers." },
  reptile: { clue: "It is cold-blooded. It has breathed with lungs since the day it hatched.", not: ["amphibian", "mammal"], why: "Amphibians are cold-blooded too, but they start life with gills. This one never had gills, so it is a reptile." },
  turtle: { clue: "It lives in the sea and is cold-blooded. It has breathed with lungs since the day it hatched.", not: ["fish", "amphibian"], why: "Fish have gills all their lives and amphibians start with gills. This one never had any, so it is a reptile." },
  amphibian: { clue: "It is cold-blooded. It had gills when it was young, and has lungs now.", not: ["reptile", "fish"], why: "Fish keep their gills and reptiles never have any. Only amphibians swap gills for lungs." },
  fish: { clue: "It is cold-blooded. It will have gills for its whole life.", not: ["amphibian", "reptile"], why: "Most amphibians lose their gills as they grow up. Animals with a backbone that keep them for life are fish." },
  shark: { clue: "It gives birth to live pups. It is cold-blooded and has gills.", not: ["mammal", "reptile"], why: "Giving birth does not make it a mammal. Mammals have lungs and milk. With gills for life, it is a fish." },
  manta_ray: { clue: "It gives birth to live pups. It is cold-blooded and has gills.", not: ["mammal", "reptile"], why: "Giving birth does not make it a mammal. Mammals have lungs and milk. With gills for life, it is a fish." },
  insect: { clue: "It has no backbone. It walks on three pairs of legs.", not: ["An arachnid", "crustacean"], why: "Spiders and other arachnids have four pairs of legs, and crabs have five. Three pairs means an insect." },
  crustacean: { clue: "It has no backbone. It has five pairs of legs, counting its claws.", not: ["An arachnid", "insect"], why: "Insects have three pairs of legs and arachnids have four. Five pairs means a crustacean, like a crab or lobster." },
  mollusc: { clue: "It has no backbone. It has no hard case and no jointed legs.", not: ["crustacean", "insect"], why: "Crustaceans and insects have a hard case and jointed legs. Molluscs, such as slugs, squid and octopuses, are soft." },
};

// What each year works on first. Anything the player has already got right again and again drops down the list,
// and so does whatever the last animal asked, so two animals in a row never run through the same questions.
const PLAN = { 3: ["skeleton", "cover", "diet", "group", "teeth"], 4: ["backbone", "group", "diet", "role", "teeth", "kin"], 5: ["two", "young", "breath", "role", "kin"], 6: ["two", "kin", "young", "role", "teeth"] };
const SPARE = { 3: ["young", "backbone", "breath"], 4: ["cover", "skeleton", "young", "breath"], 5: ["teeth", "cover", "skeleton"], 6: ["breath", "cover", "skeleton"] };
const SAME = { backbone: "bones", skeleton: "bones", group: "group", kin: "group", two: "group", diet: "diet", teeth: "diet", role: "diet" };
// for an animal with no bones, its cover and its skeleton are one and the same thing, so only one of them is asked
const sameAs = (id, a) => (id === "cover" && ["insect", "crustacean"].includes(a.group) ? "bones" : SAME[id] || id);
export const topicOf = (q) => `${q.id}:${q.tag}`;

// No hunt turns up the same thing twice: a clue whose picture is taken shows the next one that fits its words.
const ALSO = {
  cover: { reptile: ["shed", "scale"] }, diet: { panda: ["nibbled"] },
  group: { gecko: ["barkeggs"], reptile: ["nest"], amphibian: ["damp"], insect: ["case"], fish: ["bubbles"], mollusc: ["crack"] },
  two: { mammal: ["puff"], whale: ["puff"], bird: ["beak"], penguin: ["beak"], reptile: ["scale"], turtle: ["nest"], amphibian: ["damp"], fish: ["bubbles"], shark: ["bubbles"], manta_ray: ["bubbles"], insect: ["case"], crustacean: ["shell"], mollusc: ["squash"] },
  breath: { whale: ["bubbles"], fish: ["fin"], shark: ["fin"], manta_ray: ["fin"] },
};
ALSO.kin = ALSO.group;
const picsOf = (q, a) => { const more = ALSO[q.id] || {}; return [q.pic, ...(more[a.id] || more[kindOf(a)] || more[a.group] || [])]; };
// One picture for each clue, all different and none the same as the last sign; null if it cannot be done.
function distinct(qs, a, used = [TRACK_PIC[a.id]]) {
  if (!qs.length) return [];
  for (const p of picsOf(qs[0], a)) if (!used.includes(p)) { const rest = distinct(qs.slice(1), a, [...used, p]); if (rest) return [p, ...rest]; }
  return null;
}

export function questionsFor(a, year, known = {}, last = []) {
  const all = [...PLAN[year].map((k) => [k, 2]), ...SPARE[year].map((k) => [k, 1])].map(([k, w]) => { const q = Q[k](a, year); return q && { q, w: w + (WATCH.includes(q.pic) ? 0 : 0.5) + Math.random() * 0.8 - 0.55 * Math.min(4, known[topicOf(q)] || 0) - (last.includes(topicOf(q)) ? 2.5 : last.some((t) => t.startsWith(q.id + ":")) ? 0.4 : 0) }; }).filter(Boolean).sort((x, y) => y.w - x.w);
  const out = [], used = new Set(), said = new Set();
  const add = (q) => { const k = sameAs(q.id, a); if (used.has(k) || said.has(q.clue) || out.length >= 4 || !distinct([...out, q], a)) return; used.add(k); said.add(q.clue); out.push(q); };
  all.forEach((x) => add(x.q));
  if (out.length < 3) for (const k of ["breath", "diet", "cover", "young", "group"]) { const q = out.length < 3 && Q[k](a, year); if (q) add(q); }
  const pics = distinct(out, a); out.forEach((q, i) => (q.pic = pics[i]));
  return shuffle(out);
}

// three names to choose from: the animal and two that could be mistaken for it, so the signs have to settle it
export function lineup(a) {
  const [x, y, why] = LOOK[a.id], opts = shuffle([a.name, x, y]);
  return { opts, a: opts.indexOf(a.name), why };
}
const LOOK = {
  red_deer_stag: ["Roe deer", "Wild boar", "A roe deer could not reach that high, and a boar has no antlers to rub."],
  deer_doe: ["Red deer stag", "Brown hare", "A stag's prints are much bigger, and a hare has paws, not hooves."],
  red_fox: ["Grey wolf", "Badger", "A wolf's print is far bigger, and a badger's is wide with five toes in a row."],
  wolf: ["Red fox", "Lynx", "A fox's print is small, and a lynx keeps its claws tucked in."],
  owl: ["Buzzard", "Woodpecker", "A buzzard hunts by day and mews. A woodpecker eats grubs, so it leaves no bones."],
  brown_bear: ["Grey wolf", "Badger", "A wolf's print shows four toes. A badger has five, but its foot is far smaller."],
  frog_static: ["Common toad", "Smooth newt", "A toad lays its eggs in long strings, and a newt lays them one by one."],
  dragonfly: ["Pond skater", "Great diving beetle", "A dragonfly nymph climbs a reed, splits its old skin and flies away."],
  dragonfly_red: ["Hawker dragonfly", "Ladybird", "A hawker flies up and down and hardly ever rests, and a ladybird is slow and round."],
  butterfly: ["Garden snail", "Ladybird", "A snail buries white eggs in soil. A ladybird's young eat greenfly, not leaves."],
  lion: ["Cheetah", "Spotted hyena", "A cheetah and a hyena both leave claw marks. Neither of them can roar."],
  elephant: ["Hippopotamus", "White rhinoceros", "A hippo's print shows four toes and a rhino's shows three. Neither is as wide."],
  giraffe: ["Impala", "Plains zebra", "An impala and a zebra feed low down. Only a giraffe reaches the top branches."],
  zebra: ["Wildebeest", "Warthog", "A wildebeest and a warthog both leave a print split in two."],
  crocodile: ["Rock python", "Nile monitor lizard", "A python leaves no footprints, and a lizard's thin tail leaves only a line."],
  clownfish: ["Blue tang", "Lionfish", "Neither of the others could live among an anemone's stings."],
  blue_tang: ["Lionfish", "Clownfish", "A lionfish hunts other fish, and a clownfish stays close to its anemone."],
  lionfish: ["Clownfish", "Barracuda", "A clownfish is too small to scare them, and a barracuda is plain silver."],
  shark: ["Bottlenose dolphin", "Manta ray", "A dolphin's fin curves back and keeps rolling out of sight as it comes up to breathe."],
  manta_ray: ["Great white shark", "Green turtle", "A shark's shadow is long and thin, and a turtle's is small and oval."],
  sea_turtle: ["Fur seal", "Sea snake", "A seal has pups, so it has no eggs to bury. A sea snake has no flippers."],
  octopus: ["Moray eel", "Starfish", "An eel does not tidy its meals into a pile, and a starfish has no den."],
  crab_animated: ["Lobster", "Starfish", "A lobster walks forwards, and a starfish leaves no sharp marks."],
  jellyfish: ["Common octopus", "Sea slug", "An octopus is not see-through, and a sea slug creeps along the bottom."],
  starfish: ["Sea urchin", "Lobster", "An urchin scrapes up algae. A lobster crushes shells, so they would be in bits."],
  dolphin: ["Great white shark", "Humpback whale", "A shark is silent and never blows spray. A humpback's spout is far taller."],
  whale: ["Bottlenose dolphin", "Green turtle", "A dolphin makes only a small puff, and a turtle makes no spout at all."],
  orca: ["Great white shark", "Bottlenose dolphin", "A shark's fin is grey, and seals do not flee from a dolphin."],
  tiger: ["Leopard", "Sun bear", "A leopard's paw is half that size, and a sun bear's print shows five long claws."],
  panda: ["Red panda", "Golden monkey", "A red panda nibbles leaves and thin shoots. Neither of them could crush thick stalks."],
  frog: ["Tree snake", "Cicada", "A snake cannot call, and a cicada buzzes in the heat of the day."],
  gecko: ["Chameleon", "Tree snake", "A chameleon and a tree snake cannot drop their tails and grow new ones."],
  penguin: ["Gull", "Fur seal", "A gull does not slide along on its belly, and a seal has no toes to print."],
  polar_bear: ["Arctic fox", "Walrus", "A fox's print is tiny, and a walrus has flippers."],
  sea_lion: ["Emperor penguin", "Polar bear", "A penguin leaves three-toed prints, and a bear leaves paw prints."],
  seagull: ["Emperor penguin", "Snowy owl", "A penguin cannot fly overhead, and a snowy owl hoots or barks."],
};

export function adaptQ(a) {
  const right = a.adapt.opts[a.adapt.a], opts = shuffle(a.adapt.opts);
  return { q: a.adapt.q, opts, a: opts.indexOf(right), why: ADAPT_WHY[a.id] };
}

export function captionQ(a) {
  const opts = shuffle([a.verb, ...a.not]);
  return { line: a.line, opts, a: opts.indexOf(a.verb) };
}

// self check used by the test tools
export function checkAll() {
  const bad = [];
  for (const a of ANIMALS) for (const y of [3, 4, 5, 6]) {
    const qs = questionsFor(a, y);
    if (qs.length < 3) bad.push(`${a.id} y${y}: ${qs.length} questions`);
    for (const q of qs) { if (q.a < 0 || q.a >= q.opts.length || new Set(q.opts).size !== q.opts.length || !q.clue || !q.why || /undefined/.test(JSON.stringify(q))) bad.push(`${a.id} y${y} ${q.id}`); }
    const l = lineup(a); if (l.a < 0 || l.opts.length < 2) bad.push(`${a.id} lineup`);
  }
  for (const a of ANIMALS) for (const k in Q) for (const y of [3, 6]) { const q = Q[k](a, y); if (q && (q.a < 0 || !q.clue || !SIGNS[q.pic] || /undefined/.test(q.clue))) bad.push(`${a.id} ${k}: ${q.pic}`); }
  return bad;
}

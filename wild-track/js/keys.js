// Builds the clue questions for one animal. Every clue gives evidence the child can reason from;
// the answer is never just stated.
import { ANIMALS, inHabitat, ADAPT_WHY } from "./data.js";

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
  reptile: "Reptiles have dry scaly skin, breathe air and most lay leathery eggs on land.",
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
  lion: "Several mothers lie in the shade, letting each other's cubs drink their milk.", elephant: "A baby as heavy as a grown-up person reaches up to drink its mother's milk.", giraffe: "A newborn, already as tall as a grown-up, stands up and looks for its mother's milk.", zebra: "A long-legged foal gets up minutes after it is born and begins to drink milk.", tiger: "Three cubs are hidden in a thicket, waiting for their mother and her milk.", panda: "A pink baby as small as a stick of butter is held against its mother's chest to feed.", polar_bear: "Tiny cubs are born in a den under the snow and grow fat on creamy milk.", sea_lion: "A black pup calls out, and its mother finds it by its voice and lets it feed.",
};

const Q = {
  backbone(a) {
    const yes = isVert(a);
    const clue = yes
      ? pick(["When it turns, its body bends along a line of bones running down its back.", "You can make out a ridge down the middle of its back where the bones show through.", "Its body keeps a firm shape, held up by a frame of bones inside."])
      : a.group === "echinoderm" ? "Its five arms can bend any way they like. No spine runs through them."
      : SOFT.includes(a.group)
        ? pick(["Its whole body is soft and can bend in any direction.", "Nothing stiff runs through its body. It is soft all the way through."])
        : pick(["Its body is a hard case with joints. There is nothing bony inside.", "It wears its skeleton on the outside, like a tiny suit of armour."]);
    const opts = ["Yes, it has a backbone", "No, it has no backbone"];
    return { id: "backbone", q: "Does it have a backbone?", clue, opts, a: yes ? 0 : 1, pic: yes ? "spine" : SOFT.includes(a.group) ? "soft" : a.group === "echinoderm" ? "spiny" : "shell", tag: yes ? "Vertebrate" : "Invertebrate",
      why: yes ? "Animals with a backbone are called vertebrates." : "Animals without a backbone are called invertebrates." };
  },
  skeleton(a) {
    if (a.group === "echinoderm") return Q.backbone(a);
    const v = isVert(a) ? 0 : SOFT.includes(a.group) ? 2 : 1;
    const clue = [
      pick(["Its body keeps its shape from within. There is no shell, just skin over a firm frame.", "As it moves you can see joints bending under its skin."]),
      pick(["Its body is a hard case with joints, like a tiny suit of armour.", "Light glints off a hard shell that covers its whole body."]),
      pick(["Its body is soft all the way through and changes shape as it moves.", "It can squash and stretch like jelly. Nothing hard holds it up."]),
    ][v];
    const opts = ["Inside its body", "On the outside, like armour", "It has no hard skeleton"];
    return { id: "skeleton", q: "Where is its skeleton?", clue, opts, a: v, pic: ["bone", "shell", "soft"][v], tag: ["Skeleton inside", "Skeleton outside", "No skeleton"][v],
      why: ["A skeleton inside the body supports it, protects it and gives muscles something to pull on.", "A skeleton on the outside is called an exoskeleton. It protects the soft body inside.", "Some animals have no hard skeleton. Water inside their soft bodies holds their shape."][v] };
  },
  cover(a) {
    const where = inSea(a) ? "the coral" : a.hab === "polar" ? "the ice" : "a twig";
    const names = { fur: "Fur or hair", feathers: "Feathers", dryscales: "Dry scales", wetscales: "Wet, slippery scales", shell: "A hard outer shell", softbody: "Soft skin with no shell", spiny: "Tough, spiny skin" };
    let right = names[a.cover], clue;
    if (a.cover === "skin") { right = a.group === "amphibian" ? "Smooth damp skin" : "Thick bare skin"; }
    clue = a.cover === "fur" && COAT[a.id] ? COAT[a.id][0] : {
      fur: `A tuft of soft hair is caught on ${where}.`,
      feathers: `A feather drifts down and settles on ${where === "a twig" ? "the ground" : where}.`,
      dryscales: "A flake of dry, scaly skin has been left behind.",
      wetscales: "Rows of tiny shiny plates flash as it turns in the light.",
      shell: "Light glints off a hard, shiny case that covers its body.",
      softbody: "Its body is soft and squashy, with no fur, scales or shell.",
      spiny: "Its skin is rough to touch and covered in small hard bumps.",
      skin: a.group === "amphibian" ? "Its skin is bare and shiny wet. No scales, no fur, no feathers." : "Its skin is thick and almost bare, with hardly a hair on it.",
    }[a.cover];
    const all = [...Object.values(names), "Smooth damp skin", "Thick bare skin"];
    const pool = all.filter((o) => o === right || !(right.includes("skin") && o.includes("skin")));
    const whyBy = { fur: "Only mammals have fur or hair. It traps warm air next to the skin.", feathers: "Only birds have feathers. They keep a bird warm and dry and help most birds fly.", dryscales: "Reptiles have dry, waterproof scales that stop them drying out.", wetscales: "Fish are covered in overlapping scales with a slimy coat that helps them slip through water.", shell: "A hard outer shell is a skeleton on the outside. It protects the soft body inside.", softbody: "Soft-bodied animals have no shell or bones. They must stay wet.", spiny: "Starfish and sea urchins have tough skin with hard plates and spines just underneath.", skin: a.group === "amphibian" ? "Amphibians breathe partly through their damp skin, so it must never dry out." : "Some big mammals have almost no hair. Thick skin or a layer of fat protects them instead." };
    return make("cover", "What covers its body?", clue, right, pool, whyBy[a.cover], right, 3, { fur: COAT[a.id] ? COAT[a.id][1] : "fur", feathers: ["penguin", "seagull"].includes(a.id) ? "whitefeather" : "feather", dryscales: "scale", wetscales: "fishscale", shell: "shell", softbody: "soft", spiny: "spiny", skin: a.group === "amphibian" ? "damp" : "hide" }[a.cover]);
  },
  diet(a, year) {
    const o = year >= 4 ? ["A herbivore: it eats only plants", "A carnivore: it eats other animals", "An omnivore: it eats plants and animals"] : ["Only plants", "Other animals", "Both plants and animals"];
    const i = { herbivore: 0, carnivore: 1, omnivore: 2 }[a.diet];
    return { id: "diet", q: year >= 4 ? "What kind of feeder is it?" : "What does it eat?", clue: `It has been feeding on ${a.eats}.`, opts: o, a: i, pic: ["plants", "meat", "both"][i],
      tag: a.diet[0].toUpperCase() + a.diet.slice(1),
      why: ["A herbivore eats only plants. Animals cannot make their own food, so they must eat.", "A carnivore gets its nutrition by eating other animals.", "An omnivore eats both plants and animals."][i] };
  },
  group(a, year) {
    if (!GROUP_NAME[a.group] || (year < 6 && (a.group === "crustacean" || a.group === "mollusc"))) return null;
    const seaMammal = a.group === "mammal" && inSea(a);
    const clue = seaMammal ? "It swims like a fish, but it comes up to breathe air, and its calf drinks its mother's milk."
      : { mammal: MILK[a.id],
          bird: a.id === "penguin" ? "It has a beak and two stiff wings, and it keeps a hard-shelled egg warm on its feet." : "It has a beak, two legs and two wings, and it lays eggs with hard shells.",
          reptile: "It has dry scaly skin, breathes air and buries leathery eggs on land.",
          amphibian: "Its young live in water and breathe with gills. The adults breathe air and have damp skin.",
          fish: "It has fins and a tail, and slits behind its head that open and close as water flows through.",
          insect: "It has six legs, three parts to its body and a pair of feelers on its head.",
          crustacean: "It has ten jointed legs, two of them claws, and a hard shell it sheds as it grows.",
          mollusc: "It has a soft body with no bones or shell, and eight arms lined with suckers. Snails and squid are its relatives." }[a.group];
    const all = isVert(a) ? VERT.map((g) => GROUP_NAME[g]) : a.group === "insect" ? ["An insect", "A bird", "A reptile", "A crustacean"] : ["A crustacean", "A mollusc", "An insect", "A fish"];
    return make("group", "Which group does it belong to?", clue, GROUP_NAME[a.group], all, GROUP_WHY[a.group], GROUP_NAME[a.group].replace(/^An? /, "").replace(/^./, (c) => c.toUpperCase()), 3, { mammal: "milk", bird: "beak", reptile: "scale", amphibian: "damp", fish: "fin", insect: "legs6", crustacean: "claw", mollusc: "arms" }[a.group]);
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
  young(a) {
    const opts = ["It is born live", "It hatches from an egg, already looking like its parents", "It hatches from an egg, then changes shape completely"];
    const i = { live: 0, egg: 1, meta: 2 }[a.young];
    if (i === undefined) return null;
    const clue = a.young === "live" ? (a.group === "fish" ? "A pup swims out from its mother fully formed. No eggs were laid." : `${MILK[a.id] || "A newborn is feeding beside its mother."} There is no eggshell anywhere.`)
      : a.young === "egg" ? (inSea(a) && a.group !== "reptile" ? "A cluster of tiny eggs is stuck to the rock. Inside each you can see a small copy of the adult." : "You find a clutch of eggs. The young inside already look like tiny adults.")
      : a.group === "amphibian" ? "In the water are tadpoles with tails. Some are just starting to grow legs." : "On a stem is a young one that looks nothing like the adult. It has no wings yet.";
    return { id: "young", q: "How does its life begin?", clue, opts, a: i, pic: a.young === "live" ? "milk" : a.young === "egg" ? (inSea(a) ? "eggs" : "nest") : a.group === "amphibian" ? "tadpoles" : "grub", tag: ["Born live", "Hatches from an egg", "Changes shape"][i],
      why: ["Mammals, and a few fish, give birth to live young.", "Birds, reptiles and most fish hatch from eggs looking like small adults.", "Changing shape as it grows is called metamorphosis. Frogs, butterflies and dragonflies all do it."][i] };
  },
  breath(a) {
    if (!["lungs", "gills", "air"].includes(a.breath)) return null;
    const opts = ["With lungs: it breathes air", "With gills: it takes oxygen from the water", "Through tiny holes along its body"];
    const i = { lungs: 0, gills: 1, air: 2 }[a.breath];
    const clue = a.breath === "lungs" ? (inSea(a) ? "Every few minutes it swims up to the surface, then dives again." : pick(["You can see its sides rise and fall, and hear it sniff the air.", "Its breath comes in little puffs you can hear."]))
      : a.breath === "gills" ? "It never comes to the surface. Water flows in at the front and out behind its head." : "Along each side of its body is a row of tiny holes that open and close.";
    return { id: "breath", q: "How does it breathe?", clue, opts, a: i, pic: ["puff", "bubbles", "holes"][i], tag: ["Lungs", "Gills", "Air holes"][i],
      why: ["Mammals, birds and reptiles all breathe air with lungs, even the ones that live in the sea.", "Gills take oxygen straight out of the water.", "Insects have no lungs. Air goes in through tiny holes called spiracles."][i] };
  },
  role(a) {
    if (!["predator", "prey", "both"].includes(a.role)) return null;
    const opts = ["A predator: it hunts, and nothing here hunts it", "Prey: it eats plants and is hunted", "Both: it hunts, and it is hunted"];
    const i = { predator: 0, prey: 1, both: 2 }[a.role];
    const clue = [`It eats ${a.eats}. Nothing here hunts it.`, `It eats ${a.eats}, and other animals here hunt it.`, `It eats ${a.eats}, and bigger hunters eat it in turn.`][i];
    return { id: "role", q: "Where does it fit in a food chain?", clue, opts, a: i, pic: "chain", tag: ["Predator", "Prey", "Predator and prey"][i],
      why: ["A predator hunts other animals. The one at the very top of a chain is the top predator.", "Prey animals are eaten by predators. Many are plant eaters with sharp senses.", "Animals in the middle of a food chain are both predator and prey."][i] };
  },
};

// What each year works on first. Anything the player has already got right again and again drops down the list,
// and so does whatever the last animal asked, so two animals in a row never run through the same questions.
const PLAN = { 3: ["skeleton", "cover", "diet", "group", "teeth"], 4: ["backbone", "group", "diet", "role", "teeth", "kin"], 5: ["group", "young", "breath", "role", "kin"], 6: ["backbone", "kin", "young", "role", "group", "teeth"] };
const SPARE = { 3: ["young", "backbone", "breath"], 4: ["cover", "skeleton", "young", "breath"], 5: ["cover", "diet", "teeth", "backbone"], 6: ["breath", "diet", "cover", "skeleton"] };
const SAME = { backbone: "bones", skeleton: "bones", group: "group", kin: "group", diet: "diet", teeth: "diet", role: "diet" };
export const topicOf = (q) => `${q.id}:${q.tag}`;

export function questionsFor(a, year, known = {}, last = []) {
  const all = [...PLAN[year].map((k) => [k, 2]), ...SPARE[year].map((k) => [k, 1])].map(([k, w]) => { const q = Q[k](a, year); return q && { q, w: w + Math.random() * 0.8 - 0.55 * Math.min(4, known[topicOf(q)] || 0) - (last.includes(topicOf(q)) ? 2.5 : last.some((t) => t.startsWith(q.id + ":")) ? 0.4 : 0) }; }).filter(Boolean).sort((x, y) => y.w - x.w);
  const out = [], used = new Set();
  for (const { q } of all) { const s = SAME[q.id] || q.id; if (used.has(s) || out.length >= 4) continue; used.add(s); out.push(q); }
  return shuffle(out);
}

// three names to choose from: the animal and two others from the same place
export function lineup(a) {
  const others = shuffle(inHabitat(a.hab).filter((b) => b.id !== a.id));
  others.sort((x, y) => (y.group !== a.group) - (x.group !== a.group)); // one clearly different, then any
  const two = [others[0], others[others.length - 1]].filter(Boolean);
  const opts = shuffle([a, ...two.filter((b, i, s) => s.indexOf(b) === i)]);
  return { opts: opts.map((b) => b.name), a: opts.indexOf(a) };
}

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
    for (const q of qs) { if (q.a < 0 || q.a >= q.opts.length || new Set(q.opts).size !== q.opts.length || !q.clue || !q.why) bad.push(`${a.id} y${y} ${q.id}`); }
    const l = lineup(a); if (l.a < 0 || l.opts.length < 2) bad.push(`${a.id} lineup`);
  }
  return bad;
}

// Wild Track: every habitat and animal, and the science behind the clues.
// Facts follow the National Curriculum for England science programme, Years 3 to 6.

export const HABITATS = [
  { id: "woodland", name: "Woodland", place: "Forests of Europe", need: 0, amb: "amb_woodland", ink: "#7a3f18" },
  { id: "pond", name: "Pond and meadow", place: "Britain", need: 3, amb: "amb_pond", ink: "#3c6b3a" },
  { id: "savannah", name: "Savannah", place: "East Africa", need: 6, amb: "amb_savannah", ink: "#a5611a" },
  { id: "reef", name: "Coral sea", place: "Warm oceans", need: 10, amb: "amb_reef", ink: "#14688a" },
  { id: "rainforest", name: "Jungle", place: "Asia and the tropics", need: 14, amb: "amb_rainforest", ink: "#2f6b2c" },
  { id: "polar", name: "Polar ice", place: "Arctic and Antarctic", need: 18, amb: "amb_polar", ink: "#3d6f96" },
];

// group: mammal bird reptile amphibian fish insect crustacean mollusc jellyfish echinoderm
// cover: fur feathers dryscales wetscales skin shell softbody
// young: live egg meta (egg, then changes shape as it grows); larva = not asked about
// move: stand (stays put), graze, swim, fly, hover, hop, perch, crawl, float
// m: longest side in metres. yaw: turn the model so it faces across the frame.
const A = (id, name, hab, m, group, cover, diet, young, breath, legs, move, o) =>
  Object.assign({ id, name, hab, m, group, cover, diet, young, breath, legs, move }, o);

export const ANIMALS = [
  // ---------- woodland
  A("red_deer_stag", "Red deer stag", "woodland", 2.0, "mammal", "fur", "herbivore", "live", "lungs", 4, "graze", {
    eats: "grass, heather and leaves", role: "prey",
    track: "A hoof print with two long toes side by side, and bark rubbed off a tree at head height.",
    verb: "strode", line: "The stag ___ through the bracken with its antlers held high.", not: ["scuttled", "fluttered"],
    fact: "Only male red deer grow antlers. They fall off every spring and grow back bigger.",
    adapt: { q: "Its ears can turn on their own to face any sound. How does that help it?", opts: ["It hears a predator coming early", "It keeps its head cool", "It helps it chew"], a: 0 } }),
  A("deer_doe", "Roe deer", "woodland", 1.2, "mammal", "fur", "herbivore", "live", "lungs", 4, "graze", {
    eats: "buds, leaves and brambles", role: "prey",
    track: "Small neat hoof prints, and bramble shoots nibbled off low down.",
    verb: "bounded", line: "The roe deer ___ away over the ferns in long springy leaps.", not: ["waddled", "slithered"],
    fact: "A roe deer fawn has white spots that hide it in the dappled light of the wood.",
    adapt: { q: "Its brown coat matches the dead leaves and tree trunks. What is that called?", opts: ["Camouflage", "Migration", "Hibernation"], a: 0 } }),
  A("red_fox", "Red fox", "woodland", 1.1, "mammal", "fur", "omnivore", "live", "lungs", 4, "graze", {
    eats: "voles, beetles, worms and berries", role: "both",
    track: "A narrow paw print with claw marks, and a strong musky smell by the path.",
    verb: "prowled", line: "The fox ___ along the edge of the wood, sniffing for voles.", not: ["galloped", "fluttered"],
    fact: "A fox can hear a mouse squeak under the grass from the far end of a football pitch.",
    adapt: { q: "A fox has sharp pointed teeth at the front and flatter teeth at the back. What does that tell you?", opts: ["It eats both meat and plants", "It only eats grass", "It cannot chew"], a: 0 } }),
  A("wolf", "Grey wolf", "woodland", 1.6, "mammal", "fur", "carnivore", "live", "lungs", 4, "graze", {
    eats: "deer, wild boar and hares", role: "predator",
    track: "A big paw print with four toes and claws, and a long howl from the hill.",
    verb: "loped", line: "The wolf ___ along the ridge at an easy, steady run.", not: ["hopped", "fluttered"],
    fact: "Wolves live in family packs and can trot for hours without getting tired.",
    adapt: { q: "Wolves hunt together in a pack. Why does that help them?", opts: ["Together they can catch prey bigger than themselves", "It keeps them hidden", "It helps them sleep"], a: 0 } }),
  A("owl", "Eagle owl", "woodland", 0.7, "bird", "feathers", "carnivore", "egg", "lungs", 2, "perch", {
    eats: "mice, voles and rabbits", role: "predator",
    track: "A grey pellet of fur and tiny bones under a tree, and a deep hoot at dusk.",
    verb: "swooped", line: "The owl ___ down from its branch without a sound.", not: ["trotted", "paddled"],
    fact: "An owl cannot move its eyes, so it turns its whole head, almost all the way round.",
    adapt: { q: "The edges of an owl's wing feathers are soft and fringed. How does that help it hunt?", opts: ["It flies silently, so prey cannot hear it", "It flies higher", "It stays dry in rain"], a: 0 } }),
  A("brown_bear", "Brown bear", "woodland", 2.0, "mammal", "fur", "omnivore", "live", "lungs", 4, "stand", {
    eats: "berries, roots, nuts, fish and insects", role: "predator",
    track: "A huge flat footprint with five toes, and a log torn open for the grubs inside.",
    verb: "lumbered", line: "The bear ___ out of the trees, heavy and slow.", not: ["darted", "fluttered"],
    fact: "A brown bear sleeps through most of the winter and lives off the fat it built up in autumn.",
    adapt: { q: "A bear eats as much as it can in autumn. Why?", opts: ["To store fat for its long winter sleep", "To grow longer claws", "To change colour"], a: 0 } }),
  // ---------- pond and meadow
  A("frog_static", "Common frog", "pond", 0.09, "amphibian", "skin", "carnivore", "meta", "both", 4, "stand", {
    eats: "slugs, flies and worms", role: "both",
    track: "A clump of clear jelly dotted with black eggs at the edge of the water.",
    verb: "leapt", line: "The frog ___ from the bank and landed with a plop.", not: ["soared", "trotted"],
    fact: "A frog starts life as a tadpole with a tail and gills. It grows legs and lungs as it changes.",
    adapt: { q: "A frog has long, strong back legs and webbed feet. What are they for?", opts: ["Jumping far and swimming well", "Digging deep burrows", "Climbing tall trees"], a: 0 } }),
  A("dragonfly", "Hawker dragonfly", "pond", 0.1, "insect", "shell", "carnivore", "meta", "air", 6, "hover", {
    eats: "midges, flies and mosquitoes", role: "both",
    track: "An empty brown case clinging to a reed, split open down the back.",
    verb: "hovered", line: "The dragonfly ___ over the water, hanging in one spot.", not: ["plodded", "burrowed"],
    fact: "A dragonfly lives under water as a nymph for a year or more before it ever flies.",
    adapt: { q: "A dragonfly's huge eyes cover most of its head. How does that help it?", opts: ["It can see prey in almost every direction", "It can see in the dark", "It scares away fish"], a: 0 } }),
  A("dragonfly_red", "Common darter", "pond", 0.06, "insect", "shell", "carnivore", "meta", "air", 6, "hover", {
    eats: "small flying insects", role: "both",
    track: "A flash of red that keeps coming back to the same sunny twig.",
    verb: "darted", line: "The darter ___ out from its twig, snatched a fly and zipped back.", not: ["lumbered", "waddled"],
    fact: "Darters sit on a favourite perch in the sun and dash out to grab passing insects.",
    adapt: { q: "It rests in the sun before it flies. Why?", opts: ["Insects need the sun's heat to warm their flight muscles", "To dry its feathers", "To hide from fish"], a: 0 } }),
  A("butterfly", "Large white butterfly", "pond", 0.06, "insect", "shell", "herbivore", "meta", "air", 6, "hover", {
    eats: "nectar from flowers", role: "prey",
    track: "Tiny yellow eggs under a leaf, and ragged holes chewed by speckled caterpillars.",
    verb: "fluttered", line: "The butterfly ___ from flower to flower across the meadow.", not: ["stomped", "prowled"],
    fact: "A butterfly's life has four stages: egg, caterpillar, chrysalis and adult.",
    adapt: { q: "A butterfly has a long tube for a mouth that curls up like a spring. What is it for?", opts: ["Reaching the nectar deep inside flowers", "Biting leaves", "Carrying its eggs"], a: 0 } }),
  // ---------- savannah
  A("lion", "Lion", "savannah", 2.1, "mammal", "fur", "carnivore", "live", "lungs", 4, "stand", {
    eats: "zebra, wildebeest and antelope", role: "predator",
    track: "A wide paw print with no claw marks, and a roar you can feel in your chest.",
    verb: "stalked", line: "The lion ___ through the long grass, low and silent.", not: ["fluttered", "hopped"],
    fact: "A lion's roar can be heard eight kilometres away. Lions rest for up to twenty hours a day.",
    adapt: { q: "A lion's coat is the colour of dry grass. How does that help it hunt?", opts: ["Prey do not see it creeping closer", "It keeps the lion cool", "It shows other lions where it is"], a: 0 } }),
  A("elephant", "African elephant", "savannah", 6.0, "mammal", "skin", "herbivore", "live", "lungs", 4, "stand", {
    eats: "grass, leaves, bark and fruit", role: "none",
    track: "Round footprints as wide as a dinner tray, and a tree pushed right over.",
    verb: "plodded", line: "The elephant ___ to the waterhole with slow, heavy steps.", not: ["darted", "fluttered"],
    fact: "An elephant's trunk has about 40,000 muscles. Your whole body has around 600.",
    adapt: { q: "An elephant flaps its huge, thin ears. What is that adaptation for?", opts: ["Losing heat to keep cool", "Hearing under water", "Flying short distances"], a: 0 } }),
  A("giraffe", "Giraffe", "savannah", 5.0, "mammal", "fur", "herbivore", "live", "lungs", 4, "stand", {
    eats: "leaves from the tops of acacia trees", role: "prey",
    track: "Leaves stripped from thorny branches far too high for you to reach.",
    verb: "ambled", line: "The giraffe ___ between the trees on its long, slow legs.", not: ["scuttled", "burrowed"],
    fact: "A giraffe has seven bones in its neck, the same number as you. Each one is just much longer.",
    adapt: { q: "Why is a very long neck useful on the savannah?", opts: ["It reaches leaves other animals cannot", "It helps it run faster", "It keeps its head warm"], a: 0 } }),
  A("zebra", "Plains zebra", "savannah", 2.4, "mammal", "fur", "herbivore", "live", "lungs", 4, "graze", {
    eats: "grass", role: "prey",
    track: "A single rounded hoof print, and grass cropped short all around.",
    verb: "galloped", line: "The zebra ___ across the plain in a cloud of dust.", not: ["crawled", "fluttered"],
    fact: "Every zebra has its own pattern of stripes, just like your fingerprints.",
    adapt: { q: "Zebras live in a big herd. How does that keep each one safer?", opts: ["Many eyes spot danger, and a predator finds it hard to pick one out", "They share one burrow", "They take turns to eat"], a: 0 } }),
  A("crocodile", "Nile crocodile", "savannah", 4.0, "reptile", "dryscales", "carnivore", "egg", "lungs", 4, "stand", {
    eats: "fish, birds and animals that come to drink", role: "predator",
    track: "A wide groove in the mud with clawed prints either side, leading into the river.",
    verb: "basked", line: "The crocodile ___ on the bank, soaking up the morning sun.", not: ["fluttered", "galloped"],
    fact: "A crocodile's eyes, ears and nostrils sit on top of its head, so it can hide under water and still breathe.",
    adapt: { q: "A crocodile lies in the sun each morning. Why does a reptile need to do that?", opts: ["It cannot make its own body heat, so the sun warms it up", "To dry its fur", "To make food from sunlight"], a: 0 } }),
  // ---------- coral sea
  A("clownfish", "Clownfish", "reef", 0.1, "fish", "wetscales", "omnivore", "larva", "gills", 0, "swim", {
    eats: "algae and tiny animals", role: "both",
    track: "A flash of orange that never strays far from one sea anemone.",
    verb: "darted", line: "The clownfish ___ back into its anemone the moment it saw us.", not: ["trudged", "soared"],
    fact: "A clownfish lives among stinging tentacles. A slimy coat on its scales keeps it from being stung.",
    adapt: { q: "A clownfish hides in a stinging anemone. How does that help it?", opts: ["Predators will not follow it in", "It finds its way home", "It can breathe air there"], a: 0 } }),
  A("blue_tang", "Blue tang", "reef", 0.25, "fish", "wetscales", "herbivore", "larva", "gills", 0, "swim", {
    eats: "algae growing on the coral", role: "prey",
    track: "Patches of coral nibbled clean of green algae.",
    verb: "glided", line: "The blue tang ___ over the coral, grazing as it went.", not: ["stomped", "hopped"],
    fact: "Blue tangs keep a reef healthy by eating the algae that would smother the coral.",
    adapt: { q: "A blue tang has a sharp spine by its tail. What is it for?", opts: ["Defending itself from predators", "Digging in sand", "Holding on to coral"], a: 0 } }),
  A("lionfish", "Lionfish", "reef", 0.35, "fish", "wetscales", "carnivore", "larva", "gills", 0, "swim", {
    eats: "small fish and shrimps", role: "predator",
    track: "Small fish scattering from a ledge where something striped is hanging still.",
    verb: "drifted", line: "The lionfish ___ along the reef wall with its spines spread wide.", not: ["galloped", "scuttled"],
    fact: "The long spines on a lionfish carry venom. Its bold stripes are a warning to stay away.",
    adapt: { q: "A lionfish has bright stripes that are easy to see. Why would that help it?", opts: ["They warn predators that it is venomous", "They help it hide", "They keep it warm"], a: 0 } }),
  A("shark", "Great white shark", "reef", 4.5, "fish", "rough", "carnivore", "live", "gills", 0, "swim", {
    eats: "seals, fish and sea birds", role: "none",
    track: "A tall grey fin cutting the surface, and every other fish suddenly gone.",
    verb: "cruised", line: "The shark ___ past, slow and steady, watching us with one dark eye.", not: ["fluttered", "hopped"],
    fact: "A shark's skeleton is made of bendy cartilage, like your ears, and it grows new teeth all its life.",
    adapt: { q: "A shark is dark on top and white underneath. How does that help it hunt?", opts: ["From above it blends with deep water, from below with the bright surface", "It keeps it warm", "It helps it float"], a: 0 } }),
  A("manta_ray", "Manta ray", "reef", 5.0, "fish", "rough", "carnivore", "live", "gills", 0, "swim", {
    eats: "plankton, tiny animals that drift in the sea", role: "both",
    track: "A huge diamond shadow sliding over the sand.",
    verb: "soared", line: "The manta ray ___ overhead on wings wider than a car.", not: ["scurried", "stomped"],
    fact: "A manta ray has the biggest brain of any fish and swims with its mouth wide open to filter food.",
    adapt: { q: "A manta swims with its mouth wide open. Why?", opts: ["To filter tiny plankton out of the water", "To cool down", "To make a noise"], a: 0 } }),
  A("sea_turtle", "Green turtle", "reef", 1.1, "reptile", "dryscales", "herbivore", "egg", "lungs", 4, "swim", {
    eats: "sea grass and algae", role: "prey",
    track: "Wide flipper tracks up a beach, ending at a patch of dug-over sand.",
    verb: "paddled", line: "The turtle ___ up to the surface for a breath of air.", not: ["prowled", "hopped"],
    fact: "A green turtle swims back to the very beach where it hatched to lay its own eggs.",
    adapt: { q: "A turtle lives in the sea but must come up to the surface. Why?", opts: ["It is a reptile and breathes air with lungs", "To warm its shell", "To look for land"], a: 0 } }),
  A("octopus", "Common octopus", "reef", 0.9, "mollusc", "softbody", "carnivore", "larva", "gills", 8, "crawl", {
    eats: "crabs, shellfish and small fish", role: "both",
    track: "A neat pile of empty crab shells outside a gap in the rocks.",
    verb: "squeezed", line: "The octopus ___ through a crack no wider than a coin.", not: ["galloped", "flapped"],
    fact: "An octopus has three hearts, blue blood and no bones at all.",
    adapt: { q: "An octopus can change colour in less than a second. What is that for?", opts: ["Hiding from predators and from its prey", "Breathing faster", "Growing new arms"], a: 0 } }),
  A("crab_animated", "Red reef crab", "reef", 0.2, "crustacean", "shell", "omnivore", "larva", "gills", 10, "crawl", {
    eats: "worms, shellfish, seaweed and scraps", role: "both",
    track: "A sideways trail of little pin-prick marks in the sand.",
    verb: "scuttled", line: "The crab ___ sideways under a rock with its claws up.", not: ["soared", "strode"],
    fact: "A crab's skeleton is on the outside. To grow, it has to climb out of its old shell.",
    adapt: { q: "A crab has a hard shell on the outside of its body. What is the shell's main job?", opts: ["Protecting its soft body, like a suit of armour", "Helping it float", "Keeping it warm"], a: 0 } }),
  A("jellyfish", "Jellyfish", "reef", 1.0, "jellyfish", "softbody", "carnivore", "larva", "none", 0, "float", {
    eats: "plankton and tiny fish", role: "both",
    track: "A see-through bell opening and closing like an umbrella.",
    verb: "pulsed", line: "The jellyfish ___ gently upwards, trailing its tentacles behind.", not: ["strode", "scuttled"],
    fact: "A jellyfish has no brain, no heart and no bones. Its body is mostly water.",
    adapt: { q: "A jellyfish trails long stinging tentacles. What are they for?", opts: ["Catching food and keeping predators away", "Steering", "Holding on to rocks"], a: 0 } }),
  A("starfish", "Starfish", "reef", 0.6, "echinoderm", "spiny", "carnivore", "larva", "none", 5, "crawl", {
    eats: "mussels, clams and oysters", role: "both",
    track: "Empty mussel shells pulled wide open on the sea bed.",
    verb: "crept", line: "The starfish ___ over the rock on hundreds of tiny tube feet.", not: ["galloped", "swooped"],
    fact: "If a starfish loses an arm, it can grow a new one.",
    adapt: { q: "Under each arm a starfish has rows of tiny suckers. What do they do?", opts: ["Grip the rocks and pull open shells", "Help it breathe air", "Make it glow"], a: 0 } }),
  A("dolphin", "Bottlenose dolphin", "reef", 2.8, "mammal", "skin", "carnivore", "live", "lungs", 0, "swim", {
    eats: "fish and squid", role: "both",
    track: "Clicks and whistles under water, and a puff of spray at the surface.",
    verb: "leapt", line: "The dolphin ___ clear of the water and dived back in.", not: ["trudged", "scuttled"],
    fact: "A dolphin finds fish by making clicks and listening for the echo. It breathes through a blowhole.",
    adapt: { q: "A dolphin has a blowhole on top of its head. Why is it there?", opts: ["So it can breathe air quickly at the surface", "To squirt water at fish", "To smell food"], a: 0 } }),
  A("whale", "Humpback whale", "reef", 14, "mammal", "skin", "carnivore", "live", "lungs", 0, "swim", {
    eats: "krill and small fish", role: "none",
    track: "A fountain of mist far out to sea, and a long song that carries for miles.",
    verb: "surged", line: "The whale ___ up from the deep and blew a tall cloud of spray.", not: ["scuttled", "fluttered"],
    fact: "A humpback swims thousands of kilometres each year from cold seas, where it feeds, to warm seas, where its calf is born.",
    adapt: { q: "Under its skin a whale has a thick layer of fat called blubber. What is it for?", opts: ["Keeping warm in cold water", "Sinking faster", "Storing water to drink"], a: 0 } }),
  A("orca", "Orca", "reef", 7.0, "mammal", "skin", "carnivore", "live", "lungs", 0, "swim", {
    eats: "fish, seals and even other whales", role: "predator",
    track: "A black fin as tall as a grown-up, and seals hurrying out of the water.",
    verb: "sliced", line: "The orca ___ through the water with its tall fin showing.", not: ["fluttered", "crawled"],
    fact: "An orca is the largest member of the dolphin family. Nothing in the sea hunts it.",
    adapt: { q: "An orca has no predators at all. What do scientists call an animal like that?", opts: ["An apex predator, at the top of the food chain", "A producer", "A scavenger"], a: 0 } }),
  // ---------- jungle
  A("tiger", "Tiger", "rainforest", 2.8, "mammal", "fur", "carnivore", "live", "lungs", 4, "stand", {
    eats: "deer, wild pigs and buffalo", role: "predator",
    track: "Deep scratches high on a tree trunk, and a paw print as big as your face.",
    verb: "crept", line: "The tiger ___ through the shadows without snapping a twig.", not: ["fluttered", "waddled"],
    fact: "A tiger's stripes go right through to its skin, and no two tigers have the same pattern.",
    adapt: { q: "How do a tiger's stripes help it in the forest?", opts: ["They break up its outline among the shadows and stems", "They keep it cool", "They frighten birds away"], a: 0 } }),
  A("panda", "Giant panda", "rainforest", 1.6, "mammal", "fur", "herbivore", "live", "lungs", 4, "stand", {
    eats: "bamboo stems, shoots and leaves", role: "none",
    track: "Chewed bamboo stalks scattered around a flattened patch where something sat to eat.",
    verb: "ambled", line: "The panda ___ between the bamboo stems, in no hurry at all.", not: ["darted", "soared"],
    fact: "Giant pandas live in cool, misty bamboo forests in the mountains of China and eat for about twelve hours a day.",
    adapt: { q: "A panda has an extra bony bump on its wrist that works like a thumb. What is it for?", opts: ["Gripping bamboo stems while it eats", "Digging for water", "Climbing ice"], a: 0 } }),
  A("frog", "Red-eyed tree frog", "rainforest", 0.07, "amphibian", "skin", "carnivore", "meta", "both", 4, "hop", {
    eats: "crickets, flies and moths", role: "both",
    track: "A loud chirping from high in the leaves after rain.",
    verb: "clung", line: "The tree frog ___ to the wet leaf with its sticky toes.", not: ["galloped", "soared"],
    fact: "A red-eyed tree frog sleeps all day with its eyes shut. If something disturbs it, it flashes its red eyes to startle the attacker.",
    adapt: { q: "A tree frog has round sticky pads on its toes. What are they for?", opts: ["Gripping wet leaves and branches", "Tasting food", "Digging holes"], a: 0 } }),
  A("gecko", "Day gecko", "rainforest", 0.25, "reptile", "dryscales", "omnivore", "egg", "lungs", 4, "stand", {
    eats: "insects, spiders and sweet nectar", role: "both",
    track: "A papery shed skin stuck to a branch, and a tail left twitching on its own.",
    verb: "scurried", line: "The gecko ___ over the ground and froze, flat and still.", not: ["lumbered", "soared"],
    fact: "A gecko can drop its tail to escape a predator. A new one grows back.",
    adapt: { q: "A gecko can drop its tail when it is grabbed. How does that help it?", opts: ["The predator is left holding the tail while the gecko escapes", "It runs faster without it", "The tail grows into a new gecko"], a: 0 } }),
  // ---------- polar
  A("penguin", "Emperor penguin", "polar", 1.1, "bird", "feathers", "carnivore", "egg", "lungs", 2, "stand", {
    eats: "fish, krill and squid", role: "both",
    track: "A trail of three-toed prints with a long slide mark between them.",
    verb: "waddled", line: "The penguin ___ across the ice, rocking from side to side.", not: ["galloped", "fluttered"],
    fact: "Emperor penguins live in the Antarctic. The father balances the egg on his feet all winter to keep it off the ice.",
    adapt: { q: "A penguin is a bird that cannot fly. What does it use its stiff wings for?", opts: ["Swimming, like flippers", "Keeping the sun off", "Digging in snow"], a: 0 } }),
  A("polar_bear", "Polar bear", "polar", 2.5, "mammal", "fur", "carnivore", "live", "lungs", 4, "stand", {
    eats: "seals", role: "predator",
    track: "A paw print as wide as a dinner plate beside a seal's breathing hole.",
    verb: "padded", line: "The polar bear ___ over the snow on its wide, furry paws.", not: ["fluttered", "scuttled"],
    fact: "Polar bears live in the Arctic. Under its white fur, a polar bear's skin is black.",
    adapt: { q: "Why is white fur useful to a polar bear?", opts: ["It is camouflaged against the snow when it hunts", "White fur is waterproof", "It reflects moonlight"], a: 0 } }),
  A("sea_lion", "Fur seal", "polar", 1.9, "mammal", "fur", "carnivore", "live", "lungs", 4, "stand", {
    eats: "krill, fish and squid", role: "both",
    track: "A smooth belly slide on the ice between two rows of flipper prints.",
    verb: "lolloped", line: "The fur seal ___ over the rocks on its flippers.", not: ["soared", "prowled"],
    fact: "A fur seal has small ear flaps and can turn its back flippers forward to walk on land.",
    adapt: { q: "A seal's body is smooth and shaped like a torpedo. What is that shape called and why is it useful?", opts: ["Streamlined: it slips through water easily", "Camouflaged: it hides on rocks", "Insulated: it stays warm"], a: 0 } }),
  A("seagull", "Gull", "polar", 1.4, "bird", "feathers", "omnivore", "egg", "lungs", 2, "fly", {
    eats: "fish, eggs, seaweed and scraps", role: "both",
    track: "A sharp cry overhead, and white feathers caught on the ice.",
    verb: "wheeled", line: "The gull ___ in wide circles above the ice edge.", not: ["trudged", "burrowed"],
    fact: "Gulls can drink sea water. A gland above their eyes gets rid of the salt.",
    adapt: { q: "A gull has webbed feet. What are they for?", opts: ["Paddling on water", "Gripping branches", "Catching mice"], a: 0 } }),
];

export const byId = Object.fromEntries(ANIMALS.map((a) => [a.id, a]));
export const inHabitat = (h) => ANIMALS.filter((a) => a.hab === h);

// What each word means, shown after a caption is chosen.
export const VERBS = {
  strode: "walked with long, confident steps", bounded: "ran in big springy jumps", prowled: "moved quietly, looking for prey",
  loped: "ran with long easy strides", swooped: "dived down fast through the air", lumbered: "moved in a slow, heavy way",
  leapt: "jumped a long way", crawled: "moved slowly, close to the ground", hovered: "stayed in one place in the air",
  darted: "moved suddenly and very fast", fluttered: "flew with quick, light wing beats", stalked: "crept up on prey without being seen",
  plodded: "walked slowly with heavy steps", ambled: "walked at a slow, relaxed pace", galloped: "ran at full speed, like a horse",
  trudged: "walked slowly and heavily", basked: "lay still, enjoying the warmth", glided: "moved smoothly without effort",
  drifted: "was carried slowly along", cruised: "moved at a steady, unhurried speed", soared: "flew or swam high with wings spread",
  paddled: "swam by pushing with its flippers", squeezed: "pushed itself through a tight gap", scuttled: "ran with short, quick steps",
  pulsed: "moved with a steady squeeze and release", crept: "moved slowly and carefully to stay hidden", surged: "moved forward with sudden power",
  sliced: "cut cleanly through", clambered: "climbed using hands and feet", clung: "held on tightly", scurried: "hurried along with small quick steps",
  waddled: "walked with short steps, swaying side to side", padded: "walked with soft, quiet steps", lolloped: "moved with clumsy, bouncy jumps",
  wheeled: "flew round in wide circles", hopped: "made small jumps", slithered: "slid along like a snake", trotted: "ran at a gentle pace",
  stomped: "walked with loud, heavy feet", burrowed: "dug a tunnel into the ground", flapped: "beat its wings up and down",
};

// The drawing shown with each animal's last sign.
export const TRACK_PIC = {
  red_deer_stag: "hoof2", deer_doe: "hoof2", red_fox: "paw", wolf: "pawbig", owl: "pellet", brown_bear: "bearfoot", frog_static: "jelly", dragonfly: "case", dragonfly_red: "legs6", butterfly: "tinyeggs",
  lion: "catpaw", elephant: "bigfoot", giraffe: "leaves", zebra: "hoof1", crocodile: "drag", clownfish: "fishscale", blue_tang: "weed", lionfish: "shadow", shark: "fin", manta_ray: "shadow", sea_turtle: "drag",
  octopus: "shells", crab_animated: "pins", jellyfish: "soft", starfish: "shells", dolphin: "sound", whale: "puff", orca: "fin", tiger: "bark", panda: "bamboo", frog: "sound", gecko: "shed", penguin: "birdfoot", polar_bear: "pawbig", sea_lion: "drag", seagull: "whitefeather",
};

// Why each adaptation helps, shown after the adaptation question.
export const ADAPT_WHY = {
  red_deer_stag: "Deer are hunted, so the first one to hear a wolf has the best chance of getting away.", deer_doe: "Camouflage means matching your surroundings, so hunters look straight past you.", red_fox: "Pointed teeth grip and tear meat. Flat teeth grind up berries and other plants.",
  wolf: "One wolf would struggle to bring down a big deer. A pack working as a team can.", owl: "The soft fringe breaks up the rush of air that makes other birds' wings whoosh.", brown_bear: "There is little to eat in winter, so the bear lives off its own fat while it sleeps.",
  frog_static: "Long legs push hard for a big jump, and webbed feet push more water, like flippers.", dragonfly: "It catches other insects in mid-air, so it needs to spot them all around it.", dragonfly_red: "Insects cannot warm themselves from inside as we do. Cold muscles are too slow to fly.", butterfly: "It works like a drinking straw, and rolls away neatly when it flies.",
  lion: "Lions are not fast for long, so they must get close before they run.", elephant: "Warm blood flows through the thin ears, and flapping them lets the heat escape.", giraffe: "In the dry season the low leaves run out, but the giraffe still has food.", zebra: "A lion must pick one animal to chase. In a moving crowd of stripes that is hard.", crocodile: "Reptiles are cold-blooded. Their bodies are only as warm as the place around them.",
  clownfish: "The anemone's stings hurt other fish, but the clownfish has a slimy coat that protects it.", blue_tang: "The spine is as sharp as a small knife, so a bigger fish that bites gets a nasty surprise.", lionfish: "Bright colours often mean poison or venom. Hunters learn to leave them alone.", shark: "This is called countershading. The shark is hard to see from both above and below.", manta_ray: "Plankton is so small that the manta must strain huge amounts of water to get a meal.",
  sea_turtle: "It has no gills. A resting turtle can hold its breath for hours, but it must come up in the end.", octopus: "It has no shell to protect it, so not being seen is its best defence.", crab_animated: "The shell is its skeleton too. It holds the crab up and gives its muscles something to pull on.", jellyfish: "It cannot chase its food. It drifts, and the tentacles sting whatever touches them.", starfish: "It pulls steadily on both halves of a shell until the shellfish gets tired and opens.",
  dolphin: "It only has to lift the top of its head out of the water to take a breath.", whale: "Water carries heat away fast. Blubber keeps the heat in, like a thick coat.", orca: "Apex means the very top. Orcas hunt many animals, but nothing hunts them.", tiger: "Light in a forest falls in stripes too, so prey cannot see where the tiger begins and ends.", panda: "Holding the stems lets it eat quickly, and it must eat a huge amount every day.",
  frog: "It lives high in the trees where the leaves are wet, so a slip would be a long fall.", gecko: "The dropped tail keeps wriggling, which holds the predator's attention.", penguin: "Its wings are short and flat. They are no good in air, but they push hard against water.", polar_bear: "A seal that sees the bear coming will slip back into the water, so staying hidden matters.", sea_lion: "A smooth pointed shape has less water resistance, so it swims faster with less effort.", seagull: "The skin between its toes pushes against the water, like a paddle.",
};

// Food chains. Each is in order. The first is always a producer: a living plant or alga that makes its own food from sunlight.
// Names that match an animal show its picture; the others are drawn in art.js.
export const CHAINS = {
  woodland: [
    ["Bramble leaves", "Roe deer", "Grey wolf"], ["Grass", "Vole", "Red fox"], ["Oak tree", "Wood mouse", "Eagle owl"],
    ["Heather", "Red deer", "Grey wolf"], ["Oak tree", "Caterpillar", "Blue tit", "Eagle owl"],
  ],
  pond: [
    ["Pond weed", "Tadpole", "Hawker dragonfly"], ["Algae", "Water flea", "Common darter", "Common frog"], ["Grass", "Slug", "Common frog"],
    ["Flowering plant", "Large white butterfly", "Common frog"], ["Algae", "Tadpole", "Stickleback"],
  ],
  savannah: [
    ["Grass", "Plains zebra", "Lion"], ["Acacia tree", "Giraffe", "Lion"], ["Grass", "Plains zebra", "Nile crocodile"],
    ["Grass", "Grasshopper", "Lizard", "Eagle"], ["Acacia tree", "Caterpillar", "Lizard", "Eagle"],
  ],
  reef: [
    ["Algae", "Blue tang", "Great white shark"], ["Sea grass", "Green turtle", "Great white shark"], ["Plant plankton", "Krill", "Humpback whale"],
    ["Plant plankton", "Animal plankton", "Manta ray"], ["Algae", "Red reef crab", "Common octopus"], ["Plant plankton", "Animal plankton", "Clownfish", "Lionfish"],
    ["Plant plankton", "Small fish", "Bottlenose dolphin", "Orca"], ["Plant plankton", "Mussel", "Starfish"],
  ],
  rainforest: [
    ["Leaves and shoots", "Cricket", "Red-eyed tree frog", "Snake"], ["Flowering plant", "Moth", "Red-eyed tree frog"], ["Fruit tree", "Fly", "Day gecko"],
    ["Bamboo", "Bamboo rat", "Snake"], ["Fruit tree", "Fly", "Day gecko", "Snake"],
  ],
  polar: [
    ["Plant plankton", "Krill", "Emperor penguin"], ["Plant plankton", "Krill", "Fish", "Fur seal"], ["Plant plankton", "Krill", "Fish", "Emperor penguin"],
    ["Plant plankton", "Krill", "Fish", "Gull"],
  ],
};

// One tile that does not belong is mixed in with each chain. `not` says what it really eats.
export const ODD = {
  woodland: [["Blue tit", "caterpillars and seeds"], ["Blue tit", "caterpillars and seeds"], ["Blue tit", "caterpillars and seeds"], ["Blue tit", "caterpillars and seeds"], ["Grey wolf", "deer and hares"]],
  pond: [["Large white butterfly", "nectar"], ["Large white butterfly", "nectar"], ["Water flea", "algae"], ["Water flea", "algae"], ["Large white butterfly", "nectar"]],
  savannah: [["Eagle", "lizards and other small animals"], ["Plains zebra", "grass"], ["Lizard", "insects"], ["Lion", "zebra and antelope"], ["Plains zebra", "grass"]],
  reef: [["Starfish", "mussels and clams"], ["Starfish", "mussels and clams"], ["Green turtle", "sea grass"], ["Green turtle", "sea grass"], ["Starfish", "mussels and clams"], ["Green turtle", "sea grass"], ["Green turtle", "sea grass"], ["Green turtle", "sea grass"]],
  rainforest: [["Tiger", "deer and wild pigs"], ["Tiger", "deer and wild pigs"], ["Tiger", "deer and wild pigs"], ["Day gecko", "insects and nectar"], ["Tiger", "deer and wild pigs"]],
  polar: [["Polar bear", "seals, at the other end of the world"], ["Starfish", "mussels and clams"], ["Starfish", "mussels and clams"], ["Starfish", "mussels and clams"]],
};

// A small food web for Years 5 and 6: two plants, two plant eaters and one hunter that eats both.
export const WEBS = {
  woodland: ["Grass", "Vole", "Oak tree", "Wood mouse", "Eagle owl"], pond: ["Algae", "Water flea", "Pond weed", "Tadpole", "Stickleback"], savannah: ["Grass", "Plains zebra", "Acacia tree", "Giraffe", "Lion"],
  reef: ["Algae", "Blue tang", "Sea grass", "Green turtle", "Great white shark"], rainforest: ["Leaves and shoots", "Cricket", "Flowering plant", "Moth", "Red-eyed tree frog"], polar: ["Plant plankton", "Krill", "Plant plankton", "Animal plankton", "Fish"],
};

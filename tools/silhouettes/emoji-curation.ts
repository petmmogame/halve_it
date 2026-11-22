/**
 * Hand curation of the emoji outlines: what to leave out, and what to call
 * each thing in the "It's …" line. Keys are Unicode emoji names.
 */

/**
 * Left out: weapons, drugs and death (not things to cut up for fun), religious
 * objects, near-repeats of another emoji (a guide dog next to a dog), and
 * things few players would recognise.
 */
export const LEAVE_OUT = new Set([
  // Not things to cut in half for fun.
  'syringe', 'bomb', 'kitchen knife', 'dagger', 'coffin', 'funeral urn', 'cigarette', 'drop of blood', 'pill',
  'water pistol', 'prayer beads', 'hamsa', 'love hotel', 'wedding', 'nazar amulet', 'headstone',
  'middle finger', 'pile of poo', 'anatomical heart', 'lungs', 'biting lip', 'tongue', 'mouth',
  'skull and crossbones', 'person in steamy room', 'person taking bath', 'person in bed',
  'folded hands', 'person in lotus position',
  'backhand index pointing down', 'backhand index pointing left', 'backhand index pointing right',
  'ear with hearing aid', 'person in motorized wheelchair', 'leftwards hand', 'rightwards hand', 'palm down hand',
  'palm up hand', 'leftwards pushing hand', 'left-facing fist', 'raised back of hand',
  // Repeats of another outline's thing.
  'black cat', 'service dog', 'guide dog', 'oncoming bus', 'oncoming police car', 'oncoming taxi',
  'oncoming automobile', 'two-hump camel', 'front-facing baby chick', 'baby chick', 'mouse face', 'cow face',
  'rabbit face', 'cat face', 'dragon face', 'horse face', 'dog face', 'tiger face', 'pig face', 'monkey face',
  'speaker low volume', 'speaker medium volume', 'speaker high volume', 'muted speaker',
  'magnifying glass tilted right', 'open file folder', 'round pushpin', 'first quarter moon face',
  'last quarter moon face', 'sun behind large cloud', 'sun behind rain cloud', 'clinking beer mugs',
  'clinking glasses', 'locked with pen', 'locked with key', 'derelict house', 'houses', 'light rail',
  'trolleybus', 'aerial tramway', 'airplane arrival', 'airplane departure', 'spade suit', 'club suit',
  'diamond suit', 'heart suit',
  // Too obscure to name.
  'dango', 'oden', 'fish cake with swirl', 'moon viewing ceremony', 'carp streamer', 'pine decoration',
  'Japanese dolls', 'wind chime', 'alembic', 'card index', 'mahjong red dragon', 'flower playing cards',
  'tanabata tree', 'red paper lantern', 'izakaya lantern', 'Japanese post office', 'Japanese castle',
  'bento box', 'rice cracker', 'mate',
]);

/** Labels that don't follow "a(n) <name>": plurals, better-known names, proper names. */
export const LABELS: Record<string, string> = {
  grapes: 'grapes', cherries: 'cherries', skis: 'skis', books: 'books', socks: 'socks', jeans: 'jeans',
  'ballet shoes': 'ballet shoes', 'shopping bags': 'shopping bags', blueberries: 'blueberries',
  'french fries': 'fries', goggles: 'goggles', briefs: 'briefs', 'linked paperclips': 'paper clips',
  scissors: 'scissors', spaghetti: 'spaghetti', sushi: 'sushi', popcorn: 'popcorn', bubbles: 'bubbles',
  'musical notes': 'music notes', 'musical note': 'a music note', wood: 'logs', herb: 'a sprig of herbs',
  'green salad': 'a salad', 'video game': 'a game controller', bowling: 'a bowling ball and pin',
  'cricket game': 'a cricket bat', 'field hockey': 'a hockey stick', 'ice hockey': 'a hockey stick',
  'ping pong': 'a ping pong paddle', badminton: 'a badminton racket', lacrosse: 'a lacrosse stick',
  cooking: 'a frying pan', 'performing arts': 'theatre masks', construction: 'a road barrier',
  'building construction': 'a crane', sake: 'a sake bottle', 'mountain cableway': 'a cable car',
  'beverage box': 'a juice box', 'cup with straw': 'a cup with a straw', 'bowl with spoon': 'a bowl',
  'steaming bowl': 'a bowl of noodles', 'pot of food': 'a pot of stew', 'shaved ice': 'shaved ice',
  'ice cream': 'a sundae', 'soft ice cream': 'an ice cream cone', shortcake: 'a slice of cake',
  'meat on bone': 'a joint of meat', 'poultry leg': 'a chicken leg', 'Statue of Liberty': 'the Statue of Liberty',
  'american football': 'an American football', 'rugby football': 'a rugby ball', unicorn: 'a unicorn',
  'one-piece swimsuit': 'a swimsuit', 'woman’s hat': 'a sun hat', 'woman’s sandal': 'a sandal',
  'woman’s boot': 'a boot', 'man’s shoe': 'a shoe', 'woman’s clothes': 'a blouse', 'high-heeled shoe': 'a high heel',
  'running shoe': 'a sneaker', 'billed cap': 'a cap', 'telephone receiver': 'a phone handset',
  'magnifying glass tilted left': 'a magnifying glass', unlocked: 'an open padlock', locked: 'a padlock',
  'sun with face': 'a smiling sun', 'glowing star': 'a star', 'water wave': 'a wave',
  'high voltage': 'a lightning bolt', 'sun behind small cloud': 'a sun and cloud', 'cloud with rain': 'a rain cloud',
  'cloud with lightning': 'a storm cloud', 'cloud with snow': 'a snow cloud', 'black nib': 'a pen nib',
  'spiral shell': 'a seashell', 'lady beetle': 'a ladybug', bug: 'a caterpillar', 'rolled-up newspaper': 'a newspaper',
  memo: 'a notepad', label: 'a tag', 'reminder ribbon': 'an awareness ribbon', 'flag in hole': 'a golf flag',
  'umbrella on ground': 'a beach umbrella', 'flying disc': 'a frisbee', 'motor boat': 'a speedboat',
  'small airplane': 'a small plane', 'passenger ship': 'a cruise ship', 'motor scooter': 'a moped',
  'auto rickshaw': 'a rickshaw', 'sport utility vehicle': 'an SUV', 'articulated lorry': 'a lorry',
  'police car light': 'a police light', 'playground slide': 'a slide', 'railway track': 'railway tracks',
  'empty nest': 'a nest', 'four leaf clover': 'a four-leaf clover', 'ear of corn': 'a corn cob',
  'roasted sweet potato': 'a sweet potato', 'leafy green': 'a lettuce leaf', 'baguette bread': 'a baguette',
  'bottle with popping cork': 'a champagne bottle', 'tropical drink': 'a tropical cocktail',
  'cocktail glass': 'a martini glass', 'teacup without handle': 'a teacup', 'pouring liquid': 'a glass being poured',
  'hot beverage': 'a hot drink', 'artist palette': 'a paint palette', 'fishing pole': 'a fishing rod',
  headphone: 'headphones', 'ringed planet': 'Saturn', 'balance scale': 'scales', pick: 'a pickaxe',
  'carpentry saw': 'a saw', link: 'a chain link', 'satellite antenna': 'a satellite dish', 'postal horn': 'a horn',
  'desktop computer': 'a computer', 'straight ruler': 'a ruler', 'triangular ruler': 'a set square',
  'file folder': 'a folder', 'electric plug': 'a plug', 'hammer and pick': 'a hammer and pickaxe',
  'crossed swords': 'crossed swords', 'military medal': 'a medal', 'house with garden': 'a house with a garden',
  'thong sandal': 'a flip-flop', 'folding hand fan': 'a hand fan', 'jack-o-lantern': 'a jack-o’-lantern',
  thread: 'a spool of thread', yarn: 'a ball of yarn',
  'thumbs up': 'a thumbs up', 'thumbs down': 'a thumbs down', 'victory hand': 'a peace sign',
  'OK hand': 'an OK hand', 'waving hand': 'a waving hand', 'raised fist': 'a raised fist',
  'oncoming fist': 'a fist bump', 'crossed fingers': 'crossed fingers', 'love-you gesture': 'a love-you sign',
  'sign of the horns': 'rock-on horns', 'call me hand': 'a call-me hand', 'vulcan salute': 'a Vulcan salute',
  'flexed biceps': 'a flexed bicep', 'clapping hands': 'clapping hands', 'raising hands': 'raised hands',
  'open hands': 'open hands', 'palms up together': 'cupped hands', handshake: 'a handshake',
  'see-no-evil monkey': 'the see-no-evil monkey', 'hear-no-evil monkey': 'the hear-no-evil monkey',
  'speak-no-evil monkey': 'the speak-no-evil monkey', 'alien monster': 'a space invader',
  'person surfing': 'a surfer', 'person biking': 'a cyclist', 'person mountain biking': 'a mountain biker',
  'person swimming': 'a swimmer', 'person rowing boat': 'a rower', 'person lifting weights': 'a weightlifter',
  'person golfing': 'a golfer', 'person cartwheeling': 'a cartwheel', 'person juggling': 'a juggler',
  'person climbing': 'a climber', 'person running': 'a runner', 'person walking': 'a walker',
  'person fencing': 'a fencer', 'person bouncing ball': 'a basketball player', 'person playing handball': 'a handball player',
  'person playing water polo': 'a water polo player', 'horse racing': 'a jockey', skier: 'a skier',
  snowboarder: 'a snowboarder', 'person kneeling': 'a kneeling person', 'person standing': 'a standing person',
  'person with white cane': 'a person with a cane', 'person in manual wheelchair': 'a wheelchair user',
  'people with bunny ears': 'bunny-ear dancers', 'person in suit levitating': 'a levitating man',
  'man dancing': 'a dancer', 'woman dancing': 'a dancer',
  eyes: 'eyes', 'people wrestling': 'wrestlers', 'backhand index pointing up': 'a finger pointing up',
  'index pointing at the viewer': 'a finger pointing at you', 'heart hands': 'heart hands',
  'rightwards pushing hand': 'a pushing hand', 'right-facing fist': 'a fist',
  'person getting massage': 'a person getting a massage', 'person getting haircut': 'a person getting a haircut',
  'hand with fingers splayed': 'a splayed hand', 'hand with index finger and thumb crossed': 'a finger heart',
  'pinched fingers': 'pinched fingers',
};

/** "It's …" line for an emoji: the curated label, or "a"/"an" and its name. */
export const labelFor = (name: string): string => {
  const curated = LABELS[name];
  if (curated) return curated;
  const thing = name.replace(/:.*$/, '');
  // "an" before a vowel sound; "unicorn" and "one" start with consonant sounds.
  return /^[aeio]|^u(?!ni)/i.test(thing) ? `an ${thing}` : `a ${thing}`;
};

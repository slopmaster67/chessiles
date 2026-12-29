// Names for the computer players, made the way the owner makes them: a start you half know, often with one vowel echoed (Raba-, Koko-),
// then a formal ending from another language that breaks the echo. Now and then a spelling nobody dared to correct. Never an everyday word.
const KNOWN = 'Misichus Johnanquis Allebard Caustian Barbudit Torains Lauberdich Rabadus Hawator Kokonevski Pontipaban Mordelieae Tischus Repribitratis Quintusiat Movoten Stastkyajlle'.split(' ')
const STEMS = 'johna ruba alle barbu lauber ponti quintu morde repri caustu tora marce gusta vale corne octa fabri clau bene ambro calli silve domi vita aure theo seve luci perpi grego ludo hierony balta leopo augu eusta wolfra ottoka'.split(' ')
const ENDS = { chus: 5, nquis: 5, dus: 5, tor: 4, dich: 4, bard: 4, tratis: 4, nevski: 4, siat: 3, tian: 3, paban: 3, brich: 3, bator: 3, dit: 2, ten: 2, rains: 2, bitratis: 1, lieae: 1.5, kyajlle: 0.4 }
const FIRST = 'b c d f g h k l m n p r s t v br gr pr tr'.split(' '), THEN = 'b d l m n p r s t v l r n'.split(' ')
const WORDS = /^[^aeiou]*r.r|fat|grop|sodo|gono|comod|bromo|fili|kiri|tibe|mala|grana|bup|gup|pup|pepe|tete|pipi|nene|bobo|fist|pest|test|butt|dick|cock|cunt|tit|ass|arse|anal|nig|fag|nazi|rape|rapi|porn|poo|pee|piss|turd|sperm|cum|homo|moro|hobo|solo|polo|mono|logo|loco|photo|dodo|mini|lini|bidi|zulu|guru|data|lava|java|saga|gala|papa|mama|dada|kaka|caca|drama|panama|canal|banana|salad|bana|cana|pana|brib|crib|drip|trip|strip|grip|crip|prob|drop|crop|trot|stop|prop|drum|trum|crum|grum|strum|brut|step|trek|stab|crab|grab|drab|star|trap|drag|brat|grat|crap|brag|tobacco|bomb|womb|tomb|toto|hell|slut|puss|bast|suck|fuck|shit|stin|wank|retard|kill|dead|dic|male|tamp|pad|bad|mad|sad|dad|lad|rat|bat[^o]|cat|hat|mat|pat|sat|dog|pig|cow|hen|ham|jam|bus|gun|pub|bed|red|wed|web|pen|ten.+|men|bid|lid|kid|sin|win|bin|pin|tin|fin|lip|hip|sip|tip|zip|wit|bit(?!ratis)|hit|kit|sit|top|pop|mop|hop|pot|rot|dot|hot|not|bot|mud|bud|sun|run|fun|bun|nun|nut|cut|gut|hut|cup|pup|tub|sub/
const pick = list => list[Math.floor(Math.random() * list.length)]
function ending(vowel) { // one that does not start on the echoed vowel again
  const all = Object.entries(ENDS).filter(([e]) => e.match(/[aeiouy]/)[0] !== vowel); let r = Math.random() * all.reduce((a, e) => a + e[1], 0)
  return all.find(e => (r -= e[1]) < 0)[0]
}
function invent() {
  let start, vowel
  if (Math.random() < 0.55) { const a = pick(FIRST), b = pick(THEN); vowel = pick(a[1] ? ['a', 'o'] : ['a', 'a', 'a', 'i', 'i', 'o', 'o', 'o', 'u', 'e']); if (a === b) return ''; start = a + vowel + b + vowel } else { start = pick(STEMS); vowel = start.match(/[aeiou]?$/)[0] }
  return WORDS.test(start) ? '' : start + ending(vowel)
}
export function botName(not = []) {
  for (;;) {
    let n = Math.random() < 0.3 ? pick(KNOWN) : invent(); if (n) n = n[0].toUpperCase() + n.slice(1)
    if (n.length > 5 && n.length <= 13 && !not.includes(n)) return n
  }
}

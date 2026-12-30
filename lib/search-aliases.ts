/**
 * Spellings that readers use for the same place, ruler or word: ancient and modern names,
 * scholarly and everyday transliteration, and Hindi. A search for any one of them also
 * looks for the others, so "Daśapura", "Dasapura" and "Mandsaur" all find the same entries.
 *
 * Every entry is written the way `normalizeSearchText` leaves it: lower case, no diacritics.
 */
const ALIAS_GROUPS: readonly (readonly string[])[] = [
  ["dashapura", "dasapura", "mandsaur", "mandasor", "दशपुर", "मंदसौर", "मन्दसौर"],
  ["prayaga", "prayag", "prayagraj", "allahabad", "प्रयाग", "प्रयागराज", "इलाहाबाद"],
  ["pataliputra", "patna", "पाटलिपुत्र", "पटना"],
  ["ujjayini", "ujjain", "उज्जयिनी", "उज्जैन"],
  ["vidisha", "besnagar", "vidisa", "विदिशा"],
  ["airikina", "eran", "एरण"],
  ["varanasi", "benares", "banaras", "kashi", "वाराणसी", "बनारस", "काशी"],
  ["kanyakubja", "kannauj", "कन्नौज"],
  ["takshashila", "taxila", "taksasila", "तक्षशिला"],
  ["tamralipti", "tamluk", "ताम्रलिप्ति"],
  ["kaushambi", "kosam", "kausambi", "कौशाम्बी"],
  ["kanchi", "kanci", "kanchipuram", "कांची"],
  ["vaishali", "vaisali", "basarh", "वैशाली"],
  ["shravasti", "sravasti", "saheth-maheth", "श्रावस्ती"],
  ["kushinagara", "kusinagara", "kushinagar", "kusinagar", "kasia", "कुशीनगर"],
  ["ahichchhatra", "ahichhatra", "ahicchatra", "ramnagar"],
  ["kotivarsha", "kotivarsa", "bangarh"],
  ["sthanvishvara", "sthanvisvara", "thanesar"],
  ["shripura", "sripura", "sirpur"],
  ["pratishthana", "pratisthana", "paithan"],
  ["pishtapura", "pistapura", "pithapuram"],
  ["tumbavana", "tumain"],
  ["indrapura", "indor"],
  ["sanchi", "sanci", "kakanadabota", "साँची", "सांची"],
  ["udayagiri", "उदयगिरि"],
  ["mathura", "मथुरा"],
  ["sarnath", "सारनाथ"],
  ["nalanda", "नालंदा", "नालन्दा"],
  ["ajanta", "अजंता", "अजन्ता"],
  ["deogarh", "devgarh", "देवगढ़", "देवगढ"],
  ["bodh gaya", "bodhgaya", "mahabodhi", "बोधगया"],
  ["mehrauli", "मेहरौली"],
  ["bhitargaon", "भीतरगाँव", "भीतरगांव"],
  ["junagadh", "girnar", "जूनागढ़", "जूनागढ"],
  ["amreli", "gohilwad timbo", "gohilwad", "अमरेली"],
  ["banavasi", "banavāsī", "vaijayanti"],
  ["talakad", "talakadu", "talakāḍu"],
  ["purushapura", "peshawar", "पुरुषापुर"],
  ["vatapi", "badami", "वातापि"],
  ["madurai", "मदुरै"],
  ["mahishmati", "maheshwar", "माहिष्मती"],
  ["chandragupta", "candragupta", "चंद्रगुप्त", "चन्द्रगुप्त"],
  ["chandra", "candra"],
  ["samudragupta", "समुद्रगुप्त"],
  ["kumaragupta", "कुमारगुप्त"],
  ["skandagupta", "स्कंदगुप्त", "स्कन्दगुप्त"],
  ["budhagupta", "बुधगुप्त"],
  ["harishena", "harisena", "हरिषेण"],
  ["virasena", "वीरसेन"],
  ["shiva", "siva", "shaiva", "saiva", "शिव"],
  ["vishnu", "visnu", "विष्णु"],
  ["dashavatara", "dasavatara"],
  ["yashodharman", "yasodharman"],
  ["mundeshwari", "mundesvari"],
  ["chaitya", "caitya"],
  ["lakshmana", "laksmana"],
  ["ghatotkacha", "ghatotkaca"],
  ["shamlaji", "samalaji"],
  ["jogeshwari", "jogesvari"],
  ["susunia", "susuniya"],
  ["varaha", "वराह"],
  ["buddha", "बुद्ध"],
  ["temple", "mandir", "मंदिर", "मन्दिर"],
  ["cave", "gufa", "गुफा"],
  ["stupa", "स्तूप"],
  ["pillar", "stambha", "स्तंभ", "स्तम्भ"],
  ["inscription", "abhilekh", "शिलालेख", "अभिलेख"],
  ["monastery", "vihara", "विहार"],
  ["prashasti", "prasasti", "प्रशस्ति"],
];

/** Lower-cases, strips Latin diacritics and tidies spaces, so "Sāñcī" and "sanci" compare equal. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const HAS_DEVANAGARI = /[\u0900-\u097f]/;

function containsWord(haystack: string, needle: string): boolean {
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return false;
    const before = at === 0 ? " " : haystack[at - 1];
    const after = at + needle.length >= haystack.length ? " " : haystack[at + needle.length];
    if (!/[a-z0-9\u0900-\u097f]/.test(before) && !/[a-z0-9\u0900-\u097f]/.test(after)) return true;
    from = at + 1;
  }
  return false;
}

/**
 * Returns the query itself followed by the same query with each known spelling swapped for its
 * equivalents. The catalogue is written in English, so only Latin-script equivalents are produced.
 */
export function expandSearchQuery(normalizedQuery: string): string[] {
  const variants = [normalizedQuery];
  if (!normalizedQuery) return variants;
  for (const group of ALIAS_GROUPS) {
    const hit = group.find((alias) => containsWord(normalizedQuery, alias));
    if (!hit) continue;
    for (const alias of group) {
      if (alias === hit || HAS_DEVANAGARI.test(alias)) continue;
      const variant = normalizedQuery.split(hit).join(alias);
      if (!variants.includes(variant)) variants.push(variant);
    }
  }
  return variants.slice(0, 8);
}

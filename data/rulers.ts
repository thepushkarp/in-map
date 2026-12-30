import type { ReignId } from "./reigns";

/**
 * Short ruler profiles and coin notes for the reigns panel.
 *
 * Every statement here is taken from the atlas's own entries or from the summary articles on each
 * ruler (Wikipedia, read in December 2026), which rest on Fleet, Altekar, Majumdar and Agrawal.
 * Coin legends are given as they are usually read for the type; the legend of the particular
 * specimen photographed was not read for the atlas. See docs/rulers.md.
 */
export type RulerCoin = {
  /** Name of the coin type shown in the atlas. */
  type: string;
  obverse: string;
  reverse: string;
  /** Weight standard or measurements, only where documented. */
  measure?: string;
  /** Other types struck in the ruler's name. */
  otherTypes: string;
};

export type RulerProfile = {
  genealogy: string;
  titles: string;
  developments: readonly string[];
  debates: readonly string[];
  coin?: RulerCoin;
};

export const COIN_COLLECTION_NOTE =
  "The coin photographs come from the Los Angeles County Museum of Art, the Cleveland Museum of Art, the British Museum and CNG (see Credits). The atlas holds one side of each coin at small size, and does not record which coin belongs to which collection.";

export const COIN_LEGEND_NOTE =
  "Legends are given as they are usually read for the type. The legend on this particular coin was not read for the atlas.";

export const RULER_PROFILES: Partial<Record<ReignId, RulerProfile>> = {
  "chandragupta-i": {
    genealogy:
      "Son of Ghatotkacha and grandson of Gupta, the founder of the family; the Allahabad pillar calls both of them Maharaja. He married Kumaradevi, a Licchavi princess, and their son was Samudragupta.",
    titles: "Maharajadhiraja, “great king of kings”.",
    developments: [
      "His marriage to the Licchavi princess Kumaradevi is shown on his gold coins and recalled in the inscriptions of his descendants.",
      "The Gupta era, counted from 319–320 CE, is usually linked with his accession.",
    ],
    debates: [
      "When the Gupta era began and how long he reigned.",
      "How far his kingdom reached, and whether it included Bengal.",
      "Whether the king-and-queen coins were struck by him or by Samudragupta in his parents’ memory.",
      "Whether a king named Kacha ruled after him.",
    ],
    coin: {
      type: "King-and-queen type, gold dinar",
      obverse:
        "Chandragupta and Kumaradevi stand facing each other, with their names written beside them in Gupta letters.",
      reverse:
        "A goddess seated on a lion, with the legend Licchavayah, “the Licchavis”. Which goddess is meant is debated.",
      otherTypes: "No other type is known in his name.",
    },
  },
  samudragupta: {
    genealogy:
      "Son of Chandragupta I and the Licchavi princess Kumaradevi. His queen was Dattadevi, and their son Chandragupta II came to the throne after him.",
    titles:
      "Maharajadhiraja. His coins call him Parakrama, “the valorous”, and the Allahabad pillar praises him as a king among poets.",
    developments: [
      "The Allahabad pillar inscription, composed by Harishena, lists the kings of the north whom he overthrew and the rulers of the south whom he captured and released.",
      "A stone inscription at Eran records a temple of Vishnu set up there in his reign.",
      "He performed a horse sacrifice, which his Ashvamedha coins commemorate.",
    ],
    debates: [
      "The exact years of his reign.",
      "Who Kacha was, whose coins closely resemble his.",
      "Whether his conquests meant direct rule or only tribute.",
      "Whether his elder son Ramagupta ruled briefly after him.",
      "The copper plates of Nalanda and Gaya in his name are widely held to be later.",
    ],
    coin: {
      type: "Ashvamedha (horse-sacrifice) type, gold dinar",
      obverse:
        "The sacrificial horse stands before a decorated post. The legend around it reads Rajadhirajah prithivim avitva divam jayaty ahrita-vajimedhah: “the king of kings, having protected the earth, wins heaven, having performed the horse sacrifice”.",
      reverse:
        "The queen stands holding a fly-whisk, with the legend Ashvamedha-parakramah, “he whose valour is proved by the horse sacrifice”. This side is not shown in the atlas.",
      otherTypes: "Standard, Archer, Battle-axe, Tiger-slayer and Lyrist types.",
    },
  },
  "chandragupta-ii": {
    genealogy:
      "Son of Samudragupta and Dattadevi. His queens were Dhruvadevi and Kuberanaga. His children included Kumaragupta I, Govindagupta and Prabhavatigupta.",
    titles: "Vikramaditya, Maharajadhiraja, Bhattaraka and Apratiratha.",
    developments: [
      "He campaigned against the Western Kshatrapas in Malwa, where dated inscriptions at Udayagiri (401 CE) and Sanchi (412 CE) record Gupta rule.",
      "He struck the first Gupta silver coins, modelled on Western Kshatrapa drachms and dated from about 409 CE, though surviving specimens are rare.",
      "His daughter Prabhavatigupta married the Vakataka king Rudrasena II and later governed that kingdom as regent for about twenty years.",
      "The Chinese pilgrim Faxian travelled through north India during his reign.",
    ],
    debates: [
      "Whether he annexed Gujarat and Saurashtra himself, or whether Rudrasimha III (dated coins to 415 CE) in northern Gujarat and Sarva Bhattaraka in Saurashtra held those regions until Kumaragupta I's reign.",
      "Whether his elder brother Ramagupta ruled before him.",
      "Whether the king “Chandra” of the Mehrauli iron pillar is he.",
      "How much history lies behind the legends of Vikramaditya, and whether Kalidasa lived at his court.",
    ],
    coin: {
      type: "Archer type, gold dinar",
      obverse:
        "The king stands holding a bow, with a Garuda standard beside him. The legend names him Deva-shri-maharajadhiraja-shri-Chandraguptah.",
      reverse:
        "The goddess Lakshmi seated on a lotus, with the legend Shri-Vikramah. This side is not shown in the atlas.",
      otherTypes:
        "Lion-slayer (legend Simha-vikrama), Couch (legend Rupa-kriti) and Horseman types in gold, and silver coins that name him Vikramaditya.",
    },
  },
  "kumaragupta-i": {
    genealogy:
      "Son of Chandragupta II and Queen Dhruvadevi. His queen Anantadevi was the mother of Purugupta. Skandagupta was also his son.",
    titles: "Maharajadhiraja, Parama-bhattaraka and Mahendraditya.",
    developments: [
      "Dated records of his long reign come from Bilsad, Udayagiri, Mankuwar, Sanchi and Mathura.",
      "Large hoards of his western silver drachms from Gujarat and Saurashtra, including over a thousand coins at Amreli and about 1,100 at Sanand, attest firm Gupta control of the peninsula.",
      "He performed a horse sacrifice, shown on his Ashvamedha coins.",
      "The Bhitari pillar says that his son Skandagupta restored the shaken fortunes of the family.",
    ],
    debates: [
      "Whether Saurashtra was inherited from Chandragupta II or annexed by Kumaragupta I from the local ruler Sarva Bhattaraka, whose silver drachms appear alongside his in the Sanand hoard.",
      "Whether the empire suffered reverses late in his reign, from the Pushyamitras or the Hunas.",
      "Whether the succession after him was disputed.",
      "Whether he is the Shakraditya named as the founder of Nalanda.",
      "How Ghatotkachagupta, who governed the Eran region, was related to him.",
    ],
    coin: {
      type: "Peacock (Karttikeya) type, gold dinar",
      obverse: "The king stands and feeds a peacock.",
      reverse:
        "The god Karttikeya riding his peacock, with the legend Mahendra-kumarah. This side is not shown in the atlas.",
      otherTypes:
        "Archer, Horseman, Swordsman, Lion-slayer (legend Shri-Mahendra-simhah), Tiger-slayer, Rhinoceros-slayer and Ashvamedha types.",
    },
  },
  skandagupta: {
    genealogy:
      "Son of Kumaragupta I. The records do not name his mother. Purugupta, probably his half-brother, ruled after him.",
    titles:
      "Kramaditya on his coins. An inscription of about 460–461 CE calls him “lord of a hundred kings”.",
    developments: [
      "The Bhitari pillar says that he defeated enemies whose name is read as Pushyamitras, and that he threw back the Hunas.",
      "The Junagadh rock inscription records the repair of the Sudarshana lake after a flood, under his governor Parnadatta.",
    ],
    debates: [
      "The standing of his mother, and whether his succession was disputed.",
      "Who the enemies of the Bhitari inscription were.",
      "When the Huna invasion took place.",
    ],
    coin: {
      type: "Archer type, gold dinar",
      obverse: "The king stands holding a bow, with a Garuda standard beside him.",
      reverse:
        "The goddess Lakshmi seated on a lotus, with the legend Shri-Skandaguptah or Kramadityah. This side is not shown in the atlas.",
      measure:
        "In his reign the gold coinage moved from a dinar of about 8.4 grams to a heavier standard of about 9.2 grams.",
      otherTypes:
        "King-and-queen, Chhatra, Lion-slayer and Horseman types in gold, and silver coins of the Garuda, Bull, Altar and Madhyadesha types.",
    },
  },
  "later-imperial": {
    genealogy:
      "After Skandagupta the throne passed to Purugupta and his line: Kumaragupta II, Budhagupta, Narasimhagupta Baladitya, Kumaragupta III and Vishnugupta. Their order and relationships are known mainly from seals and are still discussed.",
    titles: "Narasimhagupta used the name Baladitya on his coins.",
    developments: [
      "Dated Buddha images at Sarnath fix Kumaragupta II in 473–474 CE and Budhagupta in 476–477 CE.",
      "Budhagupta’s records run to 487–488 CE, from Bengal to Eran in Malwa.",
      "The Huna kings Toramana and Mihirakula held Malwa and Gwalior about 500–530 CE.",
      "A Damodarpur copper plate of 543–544 CE, in Vishnugupta’s reign, is the latest dated record of the imperial Guptas.",
    ],
    debates: [
      "The order of the kings after Skandagupta.",
      "How far north India outside Magadha and Bengal still obeyed them after about 500 CE.",
    ],
    coin: {
      type: "Archer type of Narasimhagupta Baladitya, gold dinar",
      obverse: "The king stands holding a bow, with a Garuda standard beside him.",
      reverse:
        "The goddess Lakshmi seated on a lotus, with the legend Baladityah. This side is not shown in the atlas.",
      otherTypes: "The later kings struck almost only the Archer type.",
    },
  },
};

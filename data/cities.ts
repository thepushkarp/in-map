export type City = {
  /** URL slug; used in `?place=` links. */
  id: string;
  name: string;
  /** Must equal a `name` in public/geo/states.geojson (checked by tests). */
  state: string;
  /** [longitude, latitude] */
  coordinates: [number, number];
  /** 1 = metro, 2 = state capital or major city, 3 = historically important city. Sets the zoom a marker appears at. */
  tier: 1 | 2 | 3;
  /** Which side of the dot the name sits on; set to "left" where the default would run into a neighbouring marker. */
  labelSide?: "left";
  ancientName?: { latin: string; devanagari: string };
  summary: string;
  /** Why the place matters historically. Shown under "Why it matters". */
  significance?: string;
};

/**
 * Prototype content. Every factual claim in `summary` and `significance` was checked against the
 * sources listed per city in docs/city-sources.md. Claims marked uncertain or single-source there
 * (see its "Needs PC's review" section) still need review by PC before release. The wording follows
 * docs/writing-guide.md.
 *
 * Gupta-era dates convert a Gupta year N to roughly N + 319/320 CE, the epoch most scholars
 * accept; because the month and the start of the Gupta year matter, conversions are given as
 * "about" a year.
 */
export const CITIES: readonly City[] = [
  // Tier 1: metros
  {
    id: "delhi",
    name: "Delhi",
    state: "Delhi",
    coordinates: [77.209, 28.614],
    tier: 1,
    ancientName: { latin: "Indraprastha", devanagari: "इन्द्रप्रस्थ" },
    summary:
      "India's capital territory, on the Yamuna. It takes in Old Delhi, the walled city Shah Jahan built in the 1640s, and New Delhi, the planned capital inaugurated in 1931.",
    significance:
      "The Iron Pillar in the Qutb complex carries an undated Sanskrit inscription of a king named Chandra. Most scholars identify him with Chandragupta II; a minority prefer Samudragupta. The pillar was brought here from elsewhere. Tradition places the Pandavas' city of Indraprastha at the Purana Qila, where excavations have found layers older than the Mauryas but no proof of the epic link.",
  },
  {
    id: "mumbai",
    name: "Mumbai",
    state: "Maharashtra",
    coordinates: [72.878, 19.076],
    tier: 1,
    summary:
      "Mumbai stands on seven islands that causeways and land reclamation joined into one between the 1780s and the 1840s. It is the state capital and India's financial centre.",
    significance:
      "On an island in Mumbai harbour, temples to Shiva were cut into the rock between the mid-5th and the 6th century. These are the Elephanta Caves, now a UNESCO World Heritage site.",
  },
  {
    id: "kolkata",
    name: "Kolkata",
    state: "West Bengal",
    coordinates: [88.364, 22.573],
    tier: 1,
    summary:
      "A port on the east bank of the Hooghly river, and the capital of West Bengal. From 1772 to 1911 it was the capital of British India.",
    significance:
      "Copper plates from Damodarpur, now in Bangladesh, record state-approved sales of land in north Bengal, which the Guptas governed as the province of Pundravardhana. The earliest plate is dated year 124 of the Gupta era (about 443 CE), in the reign of Kumaragupta I.",
  },
  {
    id: "chennai",
    name: "Chennai",
    state: "Tamil Nadu",
    coordinates: [80.271, 13.083],
    tier: 1,
    summary:
      "Chennai, on the Bay of Bengal, grew up around Fort St George, built by the English East India Company in 1639–40. The city was called Madras until 1996 and is the state capital.",
  },
  {
    id: "bengaluru",
    name: "Bengaluru",
    state: "Karnataka",
    coordinates: [77.595, 12.972],
    tier: 1,
    labelSide: "left",
    summary:
      "Bengaluru sits on the Deccan plateau, more than 900 metres above sea level. The state capital is also a centre of India's information-technology industry.",
  },
  {
    id: "hyderabad",
    name: "Hyderabad",
    state: "Telangana",
    coordinates: [78.487, 17.385],
    tier: 1,
    summary:
      "Muhammad Quli Qutb Shah founded Hyderabad in 1591, with the Charminar at its centre. Today the state capital is also a centre of the technology industry.",
  },

  // Tier 2: state and union territory capitals, and major cities
  {
    id: "amaravati",
    name: "Amaravati",
    state: "Andhra Pradesh",
    coordinates: [80.516, 16.514],
    tier: 2,
    summary:
      "A new state capital on the south bank of the Krishna river, near Vijayawada. It took over from Hyderabad as Andhra Pradesh's capital in 2024.",
    significance:
      "In the nearby village of Amaravati are the remains of the Great Stupa, a Buddhist monument founded around 200 BCE and enlarged over the following centuries. Many of its carved reliefs are now in museums, among them the British Museum. The ancient city beside it, now Dharanikota, was called Dhanyakataka and was a regional capital of the Satavahana kings.",
  },
  {
    id: "itanagar",
    name: "Itanagar",
    state: "Arunachal Pradesh",
    coordinates: [93.617, 27.084],
    tier: 2,
    summary:
      "Itanagar takes its name from Ita Fort, a large brick fort usually dated to the 14th or 15th century. The state capital lies in the foothills of the eastern Himalaya.",
  },
  {
    id: "dispur",
    name: "Dispur",
    state: "Assam",
    coordinates: [91.788, 26.14],
    tier: 2,
    ancientName: { latin: "Pragjyotishpura", devanagari: "प्राग्ज्योतिषपुर" },
    summary:
      "Assam's seat of government since the early 1970s. Dispur lies within the city of Guwahati, on the Brahmaputra.",
    significance:
      "Samudragupta's inscription on the Allahabad Pillar names Kamarupa among the frontier kingdoms whose rulers paid him taxes and homage. Around 400 CE the capital of Kamarupa was Pragjyotishpura, which is identified with Guwahati.",
  },
  {
    id: "patna",
    name: "Patna",
    state: "Bihar",
    coordinates: [85.144, 25.594],
    tier: 2,
    ancientName: { latin: "Pataliputra", devanagari: "पाटलिपुत्र" },
    summary:
      "Patna stretches along the south bank of the Ganga. It is the capital of Bihar and one of the oldest cities in India.",
    significance:
      "Pataliputra was the Mauryan capital, and is generally regarded as the capital of the Gupta empire too. The Chinese monk Faxian, who travelled from 399 to 412, spent about three years here learning Sanskrit and copying Buddhist texts. He described a palace that he attributed to Ashoka.",
  },
  {
    id: "raipur",
    name: "Raipur",
    state: "Chhattisgarh",
    coordinates: [81.63, 21.251],
    tier: 2,
    summary:
      "Raipur became the leading town of the region under British rule in the 19th century. When Chhattisgarh was carved out of Madhya Pradesh on 1 November 2000, it became the new state's capital.",
  },
  {
    id: "panaji",
    name: "Panaji",
    state: "Goa",
    coordinates: [73.827, 15.499],
    tier: 2,
    summary:
      "Panaji sits on the estuary of the Mandovi river and has been Goa's capital since 1843. In its old quarter, Fontainhas, the houses and narrow lanes date from the Portuguese period.",
  },
  {
    id: "gandhinagar",
    name: "Gandhinagar",
    state: "Gujarat",
    coordinates: [72.64, 23.22],
    tier: 2,
    summary:
      "Named after Mahatma Gandhi, Gujarat's planned capital was begun in 1966 on the Sabarmati, just north of Ahmedabad. Government offices moved there in 1970.",
  },
  {
    id: "ahmedabad",
    name: "Ahmedabad",
    state: "Gujarat",
    coordinates: [72.571, 23.023],
    tier: 2,
    summary:
      "Sultan Ahmad Shah founded Ahmedabad in 1411 on the east bank of the Sabarmati. It is now Gujarat's largest city, and its walled old city has been a UNESCO World Heritage site since 2017.",
  },
  {
    id: "chandigarh",
    name: "Chandigarh",
    state: "Chandigarh",
    coordinates: [76.779, 30.733],
    tier: 2,
    summary:
      "Le Corbusier designed this planned city from 1951. Since 1966 it has been a union territory and the shared capital of Punjab and Haryana. Its Capitol Complex is a UNESCO World Heritage site.",
  },
  {
    id: "shimla",
    name: "Shimla",
    state: "Himachal Pradesh",
    coordinates: [77.171, 31.105],
    tier: 2,
    summary:
      "Shimla runs along a ridge of the Himalayan foothills at about 2,200 metres. The British built it as a hill station and made it the summer capital of British India; it is now the state capital.",
  },
  {
    id: "ranchi",
    name: "Ranchi",
    state: "Jharkhand",
    coordinates: [85.31, 23.344],
    tier: 2,
    summary:
      "An industrial and trading centre on the Subarnarekha river. Ranchi has been the capital of Jharkhand since the state was created in November 2000.",
  },
  {
    id: "thiruvananthapuram",
    name: "Thiruvananthapuram",
    state: "Kerala",
    coordinates: [76.937, 8.524],
    tier: 2,
    summary:
      "Thiruvananthapuram, on the Arabian Sea coast, became the capital of the kingdom of Travancore in the 18th century. It is the site of the Padmanabhaswamy Temple and now the capital of Kerala, officially Keralam since August 2026.",
  },
  {
    id: "bhopal",
    name: "Bhopal",
    state: "Madhya Pradesh",
    coordinates: [77.413, 23.26],
    tier: 2,
    summary:
      "Bhopal, the state capital, is built around lakes, among them the Upper Lake, created in the 11th century. The Bhimbetka rock shelters, a UNESCO World Heritage site, lie about 45 km to the south-east.",
    significance:
      "On the railing of the Great Stupa at Sanchi, about 40 km away, an inscription records a gift by an officer of Chandragupta II. It is dated year 93 of the Gupta era, about 412 CE. Nearby stands Temple 17, small and flat-roofed, among the earliest surviving Gupta-period temples. Sanchi itself is one of the oldest Buddhist sites in India.",
  },
  {
    id: "imphal",
    name: "Imphal",
    state: "Manipur",
    coordinates: [93.938, 24.817],
    tier: 2,
    summary:
      "Imphal, the state capital, lies in a broad river valley at about 760 metres. It was the seat of the kings of Manipur. In 1944 British and Indian forces halted a Japanese offensive here.",
  },
  {
    id: "shillong",
    name: "Shillong",
    state: "Meghalaya",
    coordinates: [91.883, 25.578],
    tier: 2,
    summary:
      "Shillong sits on the plateau that shares its name, at about 1,500 metres. It was the capital of the British province of Assam from 1874, and is now the capital of Meghalaya.",
  },
  {
    id: "aizawl",
    name: "Aizawl",
    state: "Mizoram",
    coordinates: [92.717, 23.727],
    tier: 2,
    summary:
      "Aizawl is built along a steep ridge in the Mizo Hills. It became the capital when Mizoram was separated from Assam in 1972.",
  },
  {
    id: "kohima",
    name: "Kohima",
    state: "Nagaland",
    coordinates: [94.108, 25.667],
    tier: 2,
    summary:
      "In 1944 the Japanese advance into British India got no farther than Kohima, and the Battle of Kohima became a turning point of the Burma campaign. Kohima is now the hill capital of Nagaland.",
  },
  {
    id: "bhubaneswar",
    name: "Bhubaneswar",
    state: "Odisha",
    coordinates: [85.824, 20.296],
    tier: 2,
    summary:
      "Bhubaneswar has many medieval Hindu temples, among them the Lingaraja and the Mukteshwara. The state capital lies on the Kuakhai river.",
    significance:
      "At Dhauli, just south of the city, Ashoka's rock edicts include two separate edicts addressed to his officials at Tosali, the seat of government in newly conquered Kalinga. Where Tosali stood is uncertain. The fortified site of Sisupalgarh, on the city's edge, is often proposed; other sites have been suggested.",
  },
  {
    id: "jaipur",
    name: "Jaipur",
    state: "Rajasthan",
    coordinates: [75.787, 26.912],
    tier: 2,
    summary:
      "Sawai Jai Singh II founded Jaipur in 1727 on a grid plan. Its walled city, known as the Pink City, became a UNESCO World Heritage site in 2019. Jaipur is the state capital.",
  },
  {
    id: "gangtok",
    name: "Gangtok",
    state: "Sikkim",
    coordinates: [88.612, 27.331],
    tier: 2,
    summary:
      "Gangtok is built on a hillside at about 1,700 metres. Until the monarchy ended in 1975 it was the seat of the kingdom of Sikkim; it is now the state capital.",
  },
  {
    id: "agartala",
    name: "Agartala",
    state: "Tripura",
    coordinates: [91.279, 23.832],
    tier: 2,
    summary:
      "Agartala lies on the Haroa river, close to the border with Bangladesh, and its best-known landmark is the Ujjayanta Palace. It is the capital of Tripura.",
  },
  {
    id: "lucknow",
    name: "Lucknow",
    state: "Uttar Pradesh",
    coordinates: [80.946, 26.847],
    tier: 2,
    summary:
      "Asaf-ud-Daula moved his court from Faizabad to Lucknow in 1775, and the city became the capital of the Nawabs of Awadh. It lies on the Gomti river and is now the capital of Uttar Pradesh.",
  },
  {
    id: "dehradun",
    name: "Dehradun",
    state: "Uttarakhand",
    coordinates: [78.032, 30.317],
    tier: 2,
    summary:
      "Dehradun lies in the Doon valley below the Himalaya. It has been the seat of government since Uttarakhand was formed in 2000, and Gairsain was declared the state's summer capital in 2020.",
  },
  {
    id: "srinagar",
    name: "Srinagar",
    state: "Jammu & Kashmir",
    coordinates: [74.797, 34.083],
    tier: 2,
    ancientName: { latin: "Pravarapura", devanagari: "प्रवरपुर" },
    summary:
      "Srinagar spreads over both banks of the Jhelum river beside Dal Lake. It is the summer capital of Jammu & Kashmir.",
    significance:
      "Kalhana's Rajatarangini, a 12th-century chronicle, tells how King Pravarasena founded a new capital called Pravarapura. Scholars identify it with Srinagar from its topography. Pravarasena probably ruled in the 6th century, though his dates are uncertain.",
  },
  {
    id: "leh",
    name: "Leh",
    state: "Ladakh",
    coordinates: [77.578, 34.165],
    tier: 2,
    summary:
      "Leh stands at about 3,500 metres near the Indus and is the main town of Ladakh. For centuries it was a centre of the caravan trade between Kashmir, Tibet and Central Asia.",
  },
  {
    id: "puducherry",
    name: "Puducherry",
    state: "Puducherry",
    coordinates: [79.808, 11.934],
    tier: 2,
    summary:
      "France ruled Puducherry until 1 November 1954, when its administration passed to India. The cession was formalised in 1962, and the city is now the capital of the union territory of the same name.",
  },
  {
    id: "port-blair",
    name: "Sri Vijaya Puram",
    state: "Andaman & Nicobar",
    coordinates: [92.739, 11.623],
    tier: 2,
    summary:
      "The Cellular Jail here was completed in 1906 to hold political prisoners and is now a national memorial. The city, capital of the Andaman and Nicobar Islands, was called Port Blair until 2024.",
  },
  {
    id: "kavaratti",
    name: "Kavaratti",
    state: "Lakshadweep",
    coordinates: [72.636, 10.567],
    tier: 2,
    summary:
      "Kavaratti stands on a coral atoll of the same name, about 360 km off the Malabar coast. It is the capital of Lakshadweep.",
  },
  {
    id: "daman",
    name: "Daman",
    state: "Dadra and Nagar Haveli and Daman and Diu",
    coordinates: [72.832, 20.414],
    tier: 2,
    summary:
      "Daman was a Portuguese possession from 1559 until 1961. Since 2020 it has been the capital of a union territory formed that year by merging Dadra and Nagar Haveli with Daman and Diu.",
  },

  // Tier 3: historically important cities
  {
    id: "prayagraj",
    name: "Prayagraj",
    state: "Uttar Pradesh",
    coordinates: [81.846, 25.435],
    tier: 3,
    ancientName: { latin: "Prayaga", devanagari: "प्रयाग" },
    summary:
      "The Ganga and the Yamuna meet here, and the confluence is a site of the Kumbh Mela. Until 2018 the city was called Allahabad, a name that grew from Akbar's Ilahabas of the late 16th century.",
    significance:
      "The Allahabad Pillar carries edicts of Ashoka. It also bears a Sanskrit text praising Samudragupta, written by his minister Harishena and known as the Prayaga Prashasti. The text lists the northern kings Samudragupta uprooted, the southern kings he captured and released, and the frontier rulers who paid him tribute. The pillar may have been moved here from Kausambi.",
  },
  {
    id: "varanasi",
    name: "Varanasi",
    state: "Uttar Pradesh",
    coordinates: [82.99, 25.318],
    tier: 3,
    ancientName: { latin: "Kashi", devanagari: "काशी" },
    summary:
      "Stepped ghats line the riverfront of Varanasi on the west bank of the Ganga. It is one of the seven sacred cities of Hinduism.",
    significance:
      "The Buddha is said to have given his first sermon at Sarnath, just north of the city. A 5th-century seated Buddha found there, his hands in the gesture of turning the wheel of the law, is one of the best-known Gupta sculptures. It is now in the Sarnath site museum.",
  },
  {
    id: "ayodhya",
    name: "Ayodhya",
    state: "Uttar Pradesh",
    coordinates: [82.199, 26.799],
    tier: 3,
    ancientName: { latin: "Saketa", devanagari: "साकेत" },
    summary:
      "Hindus revere Ayodhya, on the Sarayu river, as the birthplace of Rama, the hero of the Ramayana.",
    significance:
      "Early Buddhist and Jain texts describe Saketa as a major city of Kosala. It is generally identified with Ayodhya, though some scholars have argued the two were distinct. An inscription from Karamdanda, in the same district, mentions Brahmins of Ayodhya; it is dated year 117 of the Gupta era, about 436 CE.",
  },
  {
    id: "mathura",
    name: "Mathura",
    state: "Uttar Pradesh",
    coordinates: [77.673, 27.492],
    tier: 3,
    ancientName: { latin: "Mathura", devanagari: "मथुरा" },
    summary:
      "Revered in Hinduism as the birthplace of Krishna, Mathura lies on the Yamuna about 40 km north-west of Agra.",
    significance:
      "Mathura was a leading centre of sculpture, best known for its red sandstone images of the Kushan and Gupta periods. In 1928 a small pillar was found here with an inscription of Chandragupta II, dated year 61 of the Gupta era (about 380 CE). It is one of the earliest dated records of his reign, and notes a dedication by a Shaiva teacher, a follower of Shiva.",
  },
  {
    id: "ujjain",
    name: "Ujjain",
    state: "Madhya Pradesh",
    coordinates: [75.785, 23.18],
    tier: 3,
    ancientName: { latin: "Ujjayini", devanagari: "उज्जयिनी" },
    summary:
      "Ujjain stands on the Shipra river and is one of the seven sacred cities of Hinduism. Ancient Indian astronomers used the meridian through the city as their prime meridian; the historian V. A. Smith called it “the Indian Greenwich”.",
    significance:
      "Ujjayini was the capital of the ancient kingdom of Avanti. Around 400 CE Chandragupta II defeated the Western Kshatrapas, and the victory brought the city under Gupta rule. Some historians think it then served as a second capital. Later tradition places the legendary king Vikramaditya, often linked to Chandragupta II, and the poet Kalidasa in Ujjain; neither link is firmly established.",
  },
  {
    id: "vidisha",
    name: "Vidisha",
    state: "Madhya Pradesh",
    coordinates: [77.808, 23.525],
    tier: 3,
    ancientName: { latin: "Vidisha", devanagari: "विदिशा" },
    summary:
      "In the late 2nd century BCE the Greek envoy Heliodorus set up a pillar to the god Vasudeva at Besnagar, the site of ancient Vidisha. The modern district town lies next to it, on the Betwa river.",
    significance:
      "At Udayagiri, a few kilometres from the city, a colossal relief in Cave 5 shows Vishnu as the boar Varaha lifting the earth goddess. Most of the site's rock-cut shrines were made around 400 CE under Chandragupta II. An inscription at Cave 6, dated year 82 of the Gupta era (about 401 CE), names him as overlord of the local ruler who gave the cave.",
  },
  {
    id: "bodh-gaya",
    name: "Bodh Gaya",
    state: "Bihar",
    coordinates: [84.991, 24.696],
    tier: 3,
    ancientName: { latin: "Uruvela", devanagari: "उरुवेला" },
    summary:
      "Buddhist tradition holds that the Buddha attained enlightenment here. The Mahabodhi Temple Complex has been a UNESCO World Heritage site since 2002.",
    significance:
      "Built entirely of brick, the present Mahabodhi Temple dates from the 5th or 6th century, in the late Gupta period. It is one of the earliest such Buddhist temples still standing in India, though it was extensively restored in the 1880s.",
  },
  {
    id: "rajgir",
    name: "Rajgir",
    state: "Bihar",
    coordinates: [85.42, 25.027],
    tier: 3,
    ancientName: { latin: "Rajagriha", devanagari: "राजगृह" },
    summary:
      "Rajgir sits in a valley surrounded by hills. As Rajagriha it was the capital of Magadha before Pataliputra, and the Buddha often stayed here.",
    significance:
      "Nalanda, a short distance to the north, grew into the largest Buddhist monastic centre of its time. Excavations date its monasteries to the 5th century. The pilgrim Xuanzang names their founder as a king Shakraditya, usually identified with the Gupta ruler Kumaragupta I.",
  },
  {
    id: "kanchipuram",
    name: "Kanchipuram",
    state: "Tamil Nadu",
    coordinates: [79.7, 12.835],
    tier: 3,
    ancientName: { latin: "Kanchi", devanagari: "काञ्ची" },
    summary:
      "A city of many temples, Kanchipuram is also known for its silk saris, registered as a geographical indication in 2005. From about the 3rd to the 9th century it was the capital of the Pallava kings.",
    significance:
      "Vishnugopa of Kanchi appears in the Allahabad Pillar inscription among the southern kings whom Samudragupta captured and then released as a favour. Historians read this as reinstating them as his subordinates. Vishnugopa is usually identified as a Pallava ruler.",
  },
  {
    id: "madurai",
    name: "Madurai",
    state: "Tamil Nadu",
    coordinates: [78.119, 9.925],
    tier: 3,
    summary:
      "Madurai is built around the Meenakshi Temple, on the Vaigai river. It was the capital of the Pandya kings and is described in early Tamil (Sangam) poetry.",
  },
  {
    id: "chhatrapati-sambhajinagar",
    name: "Chhatrapati Sambhajinagar",
    state: "Maharashtra",
    coordinates: [75.343, 19.877],
    tier: 3,
    summary:
      "Until 2023 the city was called Aurangabad, after the Mughal emperor Aurangzeb. It is the usual base for visiting the Ajanta and Ellora caves.",
    significance:
      "Most of the famous murals in the Ajanta caves, about 100 km to the north-east, were painted in the 5th century. That was the second phase of work at the site, under the Vatsagulma branch of the Vakataka dynasty; the first began around the 2nd century BCE. Another Vakataka branch was allied to the Guptas: Chandragupta II's daughter Prabhavatigupta married Rudrasena II of that branch.",
  },
];

/** Lookup table so selection by id is O(1). */
export const CITIES_BY_ID: ReadonlyMap<string, City> = new Map(CITIES.map((c) => [c.id, c]));

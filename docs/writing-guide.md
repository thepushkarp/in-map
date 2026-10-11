# Writing guide for place cards

This guide covers the text in `data/cities.ts` (`summary` and `significance`) and the small amount of interface copy around it. The aim is prose that reads as if a person who knows the subject wrote it for someone they respect: specific, plain, and easy to read aloud.

## Voice

The speaker is a well-read friend who has been to the place and has read the sources. The reader is a student or a general reader who is curious about Indian history and may not know who the Vakatakas were. The speaker points at something real (a pillar, a river bank, a dated inscription) and lets the reader see it. They do not sell the place, praise it, or tell the reader how to feel about it.

The feel is curious, concrete and quietly confident. Confidence comes from facts the reader can check. Warmth comes from choosing the detail a person would actually remember.

House conventions, matching the current file:

- Indian/British spelling: centre, metres, harbour.
- Dates as "5th century", "about 412 CE". Use "about", not "c." or "circa". Add CE or BCE whenever a date could be read either way.
- Plain transliteration without diacritics in body text (Kalidasa, Pataliputra). The ancient-name field carries the Devanagari.
- Present tense for things that exist now ("the pillar carries an inscription"). Past tense for events and for people who made things.

## Rules of thumb

Each rule can be checked by reading the card.

1. **Lead with something concrete.** The first words name a thing, person, place or date that a reader could picture (Serrell: "begin with concrete, not abstract, information").
2. **Say who did what.** "Harishena composed", not "was composed". Use the passive only when the actor is unknown or the object is the topic.
3. **One idea per sentence.** Split any sentence with two appositives or a semicolon plus a list. Aim for 15 to 20 words, never more than 25 (Smithsonian).
4. **Vary length.** Follow a long sentence with a short one. If every sentence has the same rhythm, change one.
5. **Cut ratings.** "A defining work", "a major centre" and "a great stupa" tell the reader what to think without telling them anything. Give the fact behind the rating or delete it (Getty: avoid "unsupported, qualitative judgments").
6. **Prefer verbs to abstract nouns.** "Gupta officials granted land" beats "Gupta provincial administration".
7. **Explain a specialist term once, or leave it out.** Satavahana, Vakataka, Western Kshatrapas, Kushan, prashasti, Shaiva and "Gupta year" each need a short gloss on first use. Readers who meet an unexplained word tend to stop reading (V&A).
8. **One hedge per claim, on the doubtful word.** See "Writing uncertainty and tradition".
9. **Do not repeat what the card already shows.** The state appears under the city name, so leading with "The capital of Manipur" restates it.
10. **Do not overcorrect.** Plain does not mean chatty: no jokes, rhetorical questions or "you'll find". One quietly interesting detail is enough.

## Phrases to avoid

Most of these come from the current cards. The rest are the commonest tells in Wikipedia's "Signs of AI writing" and "Words to watch" pages and in travel-copy cliché lists.

| Avoid | Why | Do this instead |
| --- | --- | --- |
| one of the world's oldest living cities; among the oldest continuously inhabited cities | Unverifiable boilerplate that every old city claims | Give the earliest date or evidence the sources support, or cut |
| cultural capital, financial capital, technology hub, temple city, city of lakes, gateway to South India, the Pink City | Epithets that replace a fact | State the fact behind the label. Keep a well-known nickname only if the card explains it |
| a defining work of, masterpiece, iconic, renowned, celebrated | Praise without content | Say what the reader would see in it, or what followed from it |
| great, major, leading, key, important, significant, pivotal, decisive | Size words with no measure | Say how: first, largest, capital of, dated to |
| known for X, Y and Z | An inventory, often a list of three | Pick the one item you can make concrete |
| stands as, serves as, is a testament to, boasts | Avoids the plain verb | "is", "has", or the fact itself |
| rich history, rich tapestry, steeped in history, vibrant, bustling, nestled, in the heart of | Brochure language | Name one thing that is there |
| not just X but Y; not only... but also | A stock contrast that inflates the second half | State both facts as separate sentences |
| ", reflecting / highlighting / underscoring / making it..." at the end of a sentence | A tacked-on claim of significance | Cut it, or make it a sentence with its own evidence |
| it is believed, it is said, historians agree | Unattributed authority | Name the source type: "an inscription records", "later tradition says" |
| golden age (of the Guptas) | A contested label, not a description | Describe what was built, written or dated |
| witnessed, flourished, rose to prominence | Vague narrative verbs | Say what happened, and when |
| Interestingly, Notably, Additionally, Moreover | Padding | Delete |
| ringed by hills (used on two cards) | Repeated stock image | Use it once at most, or find the specific landform |

Use em dashes sparingly. A full stop or comma usually does the job.

## Structure of the two fields

**`summary`: what the place is today.** Give one detail someone could picture: a river bank, a building, an altitude, a street plan. Then, if useful, one more fact (founding date, former name, capital status). Target 25 to 45 words. A shorter summary is acceptable when the only way to reach 25 words is padding. Never pad.

**`significance`: one fact a reader could repeat.** Lead with a specific fact tied to a named object, person, text or date. Optionally add a short consequence: what this fact lets us know, or what happened next. The consequence must itself be a fact, never a feeling. Up to about 75 words.

**Vary the shape between cards.** If three neighbouring cards all open "X, N km away, has...", rewrite two of them. Some workable openings:

- Object first: "The Iron Pillar in the Qutb complex carries..."
- Person first: "Harishena composed a Sanskrit eulogy of Samudragupta..."
- Source first: "The Chinese pilgrim Faxian described..."
- Date first: "In the Gupta year 82, about 401 CE, ..."
- Old name first: "Pataliputra was the capital of..."

**When the history belongs to a nearby site** (Sarnath for Varanasi, Sanchi for Bhopal, Nalanda for Rajgir, Ajanta for Chhatrapati Sambhajinagar), say so plainly and give the distance once per card. Do not repeat the same distance in both fields.

**When the evidence is regional** (Kolkata and the Pundravardhana plates from north Bengal), make the region explicit so the reader does not assume the find came from the city itself.

## Writing uncertainty and tradition

Ancient Indian history depends on inscriptions, coins, later texts and religious tradition. These carry different weight, and the card should show which one it is using. Pinker separates hedging, which is reflexive self-protection, from qualifying, which tells the reader exactly where the doubt lies. Cards should qualify and should not hedge.

Match the wording to the kind of evidence:

| Evidence | Wording |
| --- | --- |
| A dated inscription or coin | "An inscription records...", "is dated to the Gupta year 93 (about 412 CE)" |
| A contemporary eyewitness | "Faxian described..." |
| A scholarly identification most specialists accept | "a king named Chandra, usually identified as Chandragupta II" |
| A reasoned inference | "probably", "likely" (once, on the uncertain word) |
| A live disagreement | "Scholars disagree about..." followed by the two positions in a clause each |
| Later texts or local tradition | "according to later tradition", "tradition places..." |
| Sacred narrative | "traditionally the birthplace of Krishna", "the setting of the Ramayana". State it as tradition without endorsing or debunking. Avoid "myth" and "legend" as dismissive shorthand |

Practical rules:

- Put the doubt on the specific claim. In "a king named Chandra, usually identified as Chandragupta II", the identification is qualified and the inscription is not.
- One qualifier per claim. "Scholars have suggested that the Guptas may have been..." (Smarthistory) stacks two.
- Do not hedge what is certain. A dated inscription needs no "it is believed". Strunk and White: "Save the auxiliaries would, should, could, may, might, and can for situations involving real uncertainty."
- Separate evidence from tradition within a card: "He conquered the Western Kshatrapas, and later tradition makes Ujjain his second capital."
- Uncertainty that applies to every early date belongs in one "About the dates" note, not in each card. Vincent Smith's *Oxford History of India* states it once per chapter and then gives dates plainly.

## Before and after

Every "after" below is a **style example, facts pending verification**. It reuses only facts already in `data/cities.ts`, but several rewrites state a fact more precisely than the original, and that extra precision needs checking too. Do not copy any of these into the data until the fact-check pass confirms them.

**1. Varanasi.** Stock superlative opener, and praise in place of a description.

> Before (summary): One of the world's oldest living cities, on the western bank of the Ganga, with its stepped ghats.
>
> Before (significance): Sarnath, 10 km away, is where the Buddha first taught. Its 5th-century seated Buddha, turning the wheel of the law, is a defining work of Gupta sculpture.

> After (summary, style example, facts pending verification): Stone steps called ghats line the western bank of the Ganga, running down from the city to the water.
>
> After (significance, style example, facts pending verification): The Buddha gave his first teaching at Sarnath, 10 km away. A 5th-century seated Buddha from Sarnath shows him making the hand gesture for that teaching, called turning the wheel of the law.

The summary opens on something visible; the significance says what to look for in the sculpture instead of rating it.

**2. Kolkata.** An epithet, and an abstract noun where people acted.

> Before (summary): The cultural capital of eastern India on the Hooghly river, and the capital of British India until 1911.
>
> Before (significance): Bengal belonged to the Gupta realm. Copper-plate land grants from Pundravardhana in north Bengal record Gupta provincial administration in the 5th and 6th centuries.

> After (summary, style example, facts pending verification): Kolkata sits on the Hooghly river and was the capital of British India until 1911.
>
> After (significance, style example, facts pending verification): Copper plates from Pundravardhana, in north Bengal, record land grants made by Gupta provincial officials in the 5th and 6th centuries. They show that Bengal was governed as part of the Gupta empire.

"Cultural capital" goes because nothing supports it. The plates now have people acting, and the card says the evidence is from north Bengal.

**3. Chennai.** A vague role claim.

> Before: A port city on the Coromandel Coast and the capital of Tamil Nadu, long the gateway to South India.

> After (style example, facts pending verification): Tamil Nadu's capital and a port on the Coromandel Coast.

"Long the gateway" gives no period and no cargo. Add a concrete detail if the fact-check finds one; otherwise a short summary beats a padded one.

**4. Hyderabad.** A four-item "known for" list.

> Before: Founded in 1591 by Muhammad Quli Qutb Shah; known for the Charminar, its pearl and biryani traditions, and today's IT industry.

> After (style example, facts pending verification): Muhammad Quli Qutb Shah founded Hyderabad in 1591. More than four centuries later, the city is known as much for its IT industry as for the Charminar.

Two items that contrast say more than four that blur.

**5. Imphal.** The "The capital of X," template used on about eighteen cards.

> Before: The capital of Manipur, set in a broad valley ringed by hills.

> After (style example, facts pending verification): Imphal lies on the floor of a broad valley, with hills on every side. It is the capital of Manipur.

Picture first, status second. Raipur, Ranchi, Shillong, Gangtok and Agartala need the same treatment, with varied openings.

**6. Bhopal.** An undefined term, and a distance repeated in both fields.

> Before (significance): Sanchi, about 45 km to the north-east, has a Gupta-period temple and an inscription dated to the Gupta year 93 (about 412 CE).

> After (style example, facts pending verification): An inscription at Sanchi, north-east of Bhopal, is dated to the year 93 of the Gupta era, which is about 412 CE. Sanchi also has a temple built in the Gupta period.

Leads with the dated object and explains "Gupta year" once. The summary already uses "about 45 km" for Bhimbetka, so this field drops its own.

**7. Prayagraj.** Two appositives crammed into one sentence.

> Before (significance): The Allahabad Pillar, an Ashokan column, also carries the Prayaga Prashasti, a Sanskrit eulogy composed by Harishena that lists Samudragupta's conquests.

> After (style example, facts pending verification): The Allahabad Pillar was raised under Ashoka. Later, a Sanskrit poem by Harishena was carved on the same column, praising Samudragupta and listing the kings he conquered. Historians call it the Prayaga Prashasti.

Three short sentences replace one dense one, and the reader meets the poem before its technical name.

**8. Ujjain.** Evidence and tradition blended into one clause.

> Before (significance): Capital of ancient Avanti. Tradition treats it as a second capital of Chandragupta II after his conquest of the Western Kshatrapas, and links the poet Kalidasa to his court.

> After (style example, facts pending verification): Ujjayini was the capital of ancient Avanti. Chandragupta II took the region from the Western Kshatrapas, and later tradition makes the city his second capital. The same tradition places the poet Kalidasa at his court.

The original puts the conquest inside "tradition"; the rewrite separates it. Check "later" and "the region" before use.

**9. Delhi.** This card already works. Keep it close to as is.

> Before: Tradition places the Pandavas' Indraprastha here. The Iron Pillar in the Qutb complex bears a Sanskrit inscription praising a king named Chandra, commonly identified with Chandragupta II.

> After (style example, facts pending verification): Tradition places the Pandavas' Indraprastha here. The Iron Pillar in the Qutb complex carries a Sanskrit inscription praising a king named Chandra, usually identified as Chandragupta II.

The pattern to copy: a named object first, each doubt stated once on the claim it affects, tradition labelled as tradition.

## Self-check for each card

Run these in order. A card passes when every answer is yes or "fixed".

1. **Read it aloud** at speaking pace. If you stumble or run out of breath, split the sentence.
2. **Swap test.** Could any sentence appear unchanged on another city's card? Replace it with something specific to this place, or cut it.
3. **First-sentence test.** Delete the first sentence. If the card still makes sense or reads better, keep it deleted.
4. **Picture test.** Does the summary contain one thing a reader could find in a photograph?
5. **Repeat test.** Could a reader repeat one fact from `significance` to a friend in one sentence?
6. **Praise count.** Count words like great, major, important, defining, renowned. The target is zero.
7. **Hedge check.** Is each hedge on a specific claim, at most one per claim? Is tradition labelled as tradition?
8. **Term check.** Is every dynasty name and technical term explained once or removed?
9. **Neighbour check.** Read the card beside two others in the same tier. Do they open the same way? Change one.
10. **Number check.** Do dates use CE/BCE where needed and "about" rather than "c."? Does each distance appear only once?
11. **Length check.** Summary about 25 to 45 words, significance up to about 75.

## Interface copy

Suggestions only; nothing has been changed in code. All are sentence case.

| Location | Current | Suggested | Reason |
| --- | --- | --- | --- |
| `app/page.tsx` heading | Indian Subcontinent Atlas | Keep | Product name |
| `app/page.tsx` subtitle | Base map prototype. Cities now, Gupta-period sites next. | Select a city to read about it. Gupta-period sites will be added next. | "Base map prototype" is team language; tell the reader what they can do. To keep the status visible: "Early version with modern cities only. Gupta-period sites will be added next." |
| `components/PlacePanel.tsx` heading | Why it matters | History | Name what the section contains. "Why it matters" claims importance before the text shows any |
| `components/AtlasClient.tsx` loading | Drawing the map | Loading map… | The wording people expect for a status. Low priority |
| `components/PlacePanel.tsx` close label | Close place details | Close | The panel is already labelled "Place details". "Close Varanasi" (built from the city name) is clearer still |
| `lib/map-style.ts` land | Land and rivers: Natural Earth | Keep | Clear |
| `lib/map-style.ts` states | State boundaries: DataMeet (CC BY 4.0), matching the official external boundary of India | State boundaries: DataMeet (CC BY 4.0) | A credit line should only credit. If the boundary statement is a compliance requirement, give it its own line ("Boundaries follow the official map of India") and confirm the wording with its owner |
| `lib/map-style.ts` terrain | Terrain: Mapzen / AWS Terrain Tiles | Terrain: Mapzen Terrain Tiles, plus the applicable source credits | The tiles' attribution notes ask for per-source credits (for example "SRTM and GMTED2010 data courtesy of the U.S. Geological Survey"). Confirm which sources cover India first |

The page description in `app/layout.tsx` is fine as it is.

## Sources

- Wikipedia, "Signs of AI writing", https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing: the catalogue of tells (inflated significance, promotional words, "-ing" tails, negative parallelisms, rule of three, avoiding "is").
- Wikipedia, "Manual of Style/Words to watch", https://en.wikipedia.org/wiki/Wikipedia:Manual_of_Style/Words_to_watch: peacock terms, weasel attributions such as "it is believed", and care with "myth".
- V&A, "Writing Gallery Text at the V&A: A Ten Point Guide", https://www.vam.ac.uk/blog/wp-content/uploads/VA_Gallery-Text-Writing-Guidelines_online_Web.pdf (2011 edition: http://media.vam.ac.uk/media/documents/gallery_text_writing_guide_updated.pdf): write as you would speak, admit uncertainty, explain specialist words, "about" not "circa".
- Smithsonian, "Guide to Interpretive Writing for Exhibitions", https://exhibits.si.edu/wp-content/uploads/2021/09/SI-Guide-to-Interpretive-Writing-for-Exhibitions.pdf: be concrete, one idea per sentence, 15 to 20 words, write for reading aloud.
- Serrell and Whitney, *Exhibit Labels*, 3rd ed., preview: https://api.pageplace.de/preview/DT0400.9798216329954_A63012869/preview-9798216329954_A63012869.pdf: write less, begin with concrete information, know whose voice is speaking.
- Getty Museum, "Complete Guide to Adult Audience Interpretive Materials", https://www.getty.edu/education/museum_educators/downloads/aaim_completeguide.pdf: one to three ideas, no unsupported value judgments, tense conventions.
- Orwell, "Politics and the English Language", https://www.orwellfoundation.com/the-orwell-foundation/orwell/essays-and-other-works/politics-and-the-english-language/: no figures of speech you are used to seeing in print.
- Strunk, *The Elements of Style* (1918), https://www.gutenberg.org/files/37134/37134-h/37134-h.htm: "Use definite, specific, concrete language". The auxiliaries quote is from the 4th edition with E. B. White.
- Pinker interview on *The Sense of Style*, https://newrepublic.com/article/119687/steven-pinker-language-interview-jesse-singal: qualifying versus reflexive hedging; abstract "metaconcepts".
- *The Economist Style Guide*, https://www.economist.com/sites/default/files/pdfs/style_guide_12.pdf: the language of everyday speech.
- GOV.UK A to Z, "Words to avoid", https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/: replace "deliver", "drive", "hub", "robust" with specific words.
- Responsible Travel, "Come visit Banalistan", https://medium.com/@responsible_travel/travel-writing-clich%C3%A9s-come-visit-banalistan-where-there-is-something-for-everyone-1c30080ec2b4, and Hotelspeak, https://www.hotelspeak.com/2015/12/10-more-content-writing-cliches-to-avoid/: travel clichés ("nestled", "bustling", "vibrant") that describe nowhere.
- Impart, "Udayagiri Caves", https://imp-art.org/articles/udayagiri-caves/: attributing a date to its evidence ("An inscription outside Cave 6 states...").
- Smarthistory, "The Gupta Period", https://smarthistory.org/gupta-period/: a stacked hedge, and caution about the Gupta label.
- Vincent A. Smith, *The Oxford History of India* (1923), https://penelope.uchicago.edu/Thayer/E/Gazetteer/Places/Asia/India/_Texts/OXFHOI/2/2*.html: date uncertainty stated once, then dates given plainly.
- Tilezen/Joerd attribution notes, https://github.com/tilezen/joerd/blob/master/docs/attribution.md: per-source credits for terrain data.

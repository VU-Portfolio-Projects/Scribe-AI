/**
 * The sample research project. These are FICTIONAL documents written for this
 * demo: Ravipur is not a real city and none of these reports exist. They're
 * written to look like real research material, including the part that makes
 * research hard: the sources don't fully agree.
 */

export interface SampleSource {
  title: string;
  kind: string;
  author: string;
  date: string;
  text: string;
}

export const SAMPLE_PROJECT = {
  title: "Should Ravipur expand its cool-roof programme?",
  brief: "Ravipur's council is deciding whether to extend a pilot that painted roofs with reflective coating to keep homes cooler in summer. Four sources, which don't fully agree.",
  questions: [
    "How much did the pilot cool people's homes?",
    "What does each roof cost?",
    "Which homes saw the biggest difference?",
    "Did the pilot reduce heat-related illness?",
    "Did coated homes save on electricity bills?",
  ],
};

export const SAMPLE_SOURCES: SampleSource[] = [
  {
    title: "Cool Roofs Pilot: Year One Report",
    kind: "Government report",
    author: "Ravipur Municipal Corporation, Climate Cell",
    date: "March 2026",
    text: `Between March and June 2025, the Climate Cell coated the roofs of 1,200 homes in Shantinagar and Gandhi Colony with a white, solar-reflective paint. Homes were chosen from households that applied, with priority for single-storey houses where the roof is directly above the main living room.

Temperature loggers were placed in 150 coated homes and 150 similar uncoated homes nearby. Across April to June, indoor temperature at 3 pm was on average 2.1°C lower in coated homes than in uncoated ones. The difference was largest in May, the hottest month, when it reached 2.6°C. At night the difference was small, under 0.5°C.

The full cost of the pilot, including materials, labour and supervision, came to ₹22.2 lakh, or ₹1,850 per roof. The coating manufacturer recommends recoating every three years, and the Climate Cell's own inspections found visible dust and staining on about a third of roofs after the monsoon.

The pilot was not designed to measure health outcomes. Records from the two primary health centres serving the area show fewer heat-related visits in 2025 than in 2024, but 2025 was also a slightly milder summer, so the Climate Cell does not attribute the change to the coating.

In a follow-up survey of 600 coated households, 81% said they were satisfied and 74% said they would recommend the coating to a neighbour. The most common complaint was glare from the roof during the day.

The Climate Cell recommends extending the programme, beginning with homes that have tin or asbestos-cement roofs, where indoor heat is worst.`,
  },
  {
    title: "Field notes: what residents told us",
    kind: "NGO field survey",
    author: "Hamara Ghar Trust",
    date: "January 2026",
    text: `Our volunteers visited 240 households in Shantinagar between October and December 2025 and asked them about the summer with the new roof coating.

Most families said their homes felt noticeably cooler in the afternoon. Several told us the main room had become usable again between noon and 4 pm, when before they would sit outside in the shade. Women who work from home, mostly tailoring and food preparation, mentioned this most often.

Households with tin roofs described the biggest change. Using a handheld thermometer on the same afternoon, our team measured rooms under coated tin roofs up to 4.5°C cooler than similar uncoated rooms. Under concrete roofs the difference we measured was smaller, usually 1 to 2°C.

Renters had the hardest time joining the programme. Of the eligible households we spoke to, 31% were tenants who could not get their landlord's permission to coat the roof.

After the monsoon, many roofs looked grey rather than white. Residents asked whether the Corporation would come back to clean or repaint them, and nobody we spoke to knew the answer.

We did not ask about electricity use, and most households in the survey do not have air conditioning.`,
  },
  {
    title: "Cool roofs bring summer relief to Shantinagar",
    kind: "Newspaper article",
    author: "Ravipur Times",
    date: "April 2026",
    text: `Residents of Shantinagar say their homes are up to 5°C cooler since the Corporation painted their roofs white last year, and councillors now want to bring the scheme to every ward.

"My children can sleep in the afternoon again," said Sunita Devi, whose tin-roofed home was one of the first to be coated.

Councillor Imran Qureshi told the Times he would propose extending the programme to 20,000 homes over the next two years. He estimated the cost at ₹2,400 a roof, higher than the pilot because the expansion would use a more durable coating, bringing the total to about ₹4.8 crore.

Not everyone is convinced. An engineer with the Corporation, who asked not to be named, said the coating loses much of its effect if roofs are not cleaned, and that the budget for maintenance has not been decided.

The Corporation's own report on the pilot is expected to be presented to the council in May.`,
  },
  {
    title: "Budget note: options for scaling cool roofs",
    kind: "Finance department note",
    author: "Ravipur Municipal Corporation, Finance Department",
    date: "May 2026",
    text: `This note sets out costs for extending the cool-roof pilot, for the council's budget discussion.

At scale, the department estimates an average cost of ₹2,150 per roof. This includes a more durable coating than the pilot used, labour, supervision and two years of monitoring, but it does not include recoating, which the pilot report says will be needed every three years.

The department recommends a first phase of 6,000 homes, at a cost of about ₹1.29 crore, prioritising tin and asbestos-cement roofs. These make up an estimated 38% of homes in the eligible wards and are where the pilot found the largest indoor temperature reductions.

The department cautions that the evidence on health outcomes is weak. The pilot did not measure illness directly, and the council should not present the programme as a proven health intervention.

The department also notes that tenants made up a large share of households who could not join the pilot. A rule allowing tenants to apply with a simple landlord consent form, or without consent where the landlord cannot be reached, would increase uptake.

Recoating every three years would cost an estimated ₹900 per roof. The department recommends that this be budgeted from the start rather than left to a later year.`,
  },
];

# DawaDost: positioning, business model and roadmap

Living document. Last updated: **2026-12-12**.
Related: [PLAN.md](PLAN.md) (web MVP) · [PLAN-whatsapp.md](PLAN-whatsapp.md) (main patient channel).
Slide deck (14 slides, kept in step with this file): https://claude.ai/artifact/5hfNMAzCaiveXJMFc2dfQ2 · standalone copy:
[strategy-deck.html](strategy-deck.html), built from [deck/](deck/) with `python3 docs/deck/build.py` (edit the sources there, then rebuild).

**In one line:** B2B2C. Free for patients, paid for by chemists (and later by families and enterprises), delivered on WhatsApp
in the patient's own language, answering only from what the patient's own chemist has verified.

IDs: strategy decisions `SD*`, hypotheses `H*`, open questions `SQ*`.

---

## 1. Problem
- Patients with chronic conditions (diabetes, blood pressure, thyroid, cholesterol) take several medicines a day for years.
  Many don't take them as prescribed: wrong time, before vs after food, missed doses, stopping early.
- Elderly and low-literacy patients can't read English labels or prescriptions, and won't install or learn new apps.
- Their trusted source is the **local chemist**, who can't be there at 8:30 pm when the question comes up.
- Local chemists are losing these patients' **monthly refills** to e-pharmacy discounts.

## 2. Positioning
- **For patients:** *"Ask about your medicines in your own words, on WhatsApp. Answers come only from what your chemist checked."*
- **For chemists:** *"Keep your chronic-care patients: they take their medicines on time, and they come back to you for refills."*
- **For families:** *"Know your parent took their medicines, even from another city or country."*

### What sets it apart
| | DawaDost | Typical adherence apps / e-pharmacy reminders |
|---|---|---|
| Interface | Voice notes, Hindi/Hinglish/English (more languages next) | Text, mostly English |
| Install | None: WhatsApp | App install + sign-up |
| Source of truth | Record **approved by the patient's own chemist** | Self-entered or seller data |
| Safety | LLM never writes dose text; emergency check first; unverified medicines refused | Varies |
| Chemist | Strengthened (refills return to them) | Bypassed |

## 3. Business model: B2B2C
| Who pays | What they get | Willingness to pay | Role |
|---|---|---|---|
| Patient | Answers, reminders | Low | **Free** |
| Family / caregiver (incl. children living abroad) | Missed-dose and emergency alerts, weekly report, several caregivers | Medium–high | **Second revenue line** (premium) |
| Chemist / pharmacy chain | Refill reminders that bring patients back, loyalty, dashboard of refills due | Medium; must be proven by refill numbers | **Main revenue + distribution** |
| Hospitals / clinics | Adherence after discharge | Medium; slow sales | Later |
| Insurers / employers | Chronic-condition management outcomes | Medium–high; needs data | Later |
| Pharma patient-support programmes | Adherence for their brands | High | Only behind a strict firewall (no brand bias; UCPMP); possibly never |
| Government / NGOs | Rural chronic care via health workers | Grants/tenders | Pilots, credibility |

**Why chemists first:** the safety model already needs a chemist to approve the medicines, so the chemist is both the
customer and the way patients arrive. Selling and onboarding happen in one visit.

### How chemists might pay (hypotheses, not tested prices)
- Monthly fee per shop covering a set number of patients, **or** a fee per active patient.
- Chains: one contract + links to their billing software. Independent shops: through common billing tools (e.g. Marg ERP) or distributors.

### Costs per patient to watch
WhatsApp messages (paid templates outside the 24-hour window), speech-to-text, LLM, server-side voice output.
**Design lever:** reminders sent inside an open 24-hour window may cost less or nothing; a daily "le li" reply keeps the window open.
Check current Meta pricing for India before setting prices.

## 4. Roadmap
| Stage | Product | Business | Tracked in |
|---|---|---|---|
| **Now: MVP** | Safety fixes, real providers, backend + logins, extraction hardening | Pick 3–5 pilot chemists; start Meta business verification | PLAN.md M0–M2, M4; PLAN-whatsapp.md W0 |
| **Next: WhatsApp pilot** | WhatsApp as main channel; reminders + "le li" on WhatsApp; chemist dashboard (patients, refills due, approval queue) | 8-week pilot, 50–100 patients; measure H1–H5 | PLAN-whatsapp.md W1–W5 |
| **Then: paid product** | Caregiver premium; refill requests sent to the chemist; remote approval from a prescription photo; Kannada/Tamil/Telugu | First paying chemists and families; price set from pilot data | PLAN-whatsapp.md W6–W7; PLAN.md M5 |
| **Later: scale** | Billing-software links; ABDM/ABHA records; voice logging of BP/sugar; follow-up and lab reminders; Bengali/Marathi | Chains, hospitals, insurers, government pilots | n/a |

**Runs the whole way: trust and compliance.** DPDP consent and retention, Meta policy approval, the medical-device question,
clinician sign-off on templates, audit trail, incident process, and a no-advertising rule (PLAN.md G17, G18; Q6; WQ1).

**What builds up over time:** a chemist network, verified medication records, and (with consent) data on how patients phrase
questions in each language, which makes recognition and interpretation better than competitors'.

## 5. Hypotheses to prove in the pilot
| ID | Hypothesis | Measure | Target (to set before pilot) |
|---|---|---|---|
| H1 | Patients use voice on WhatsApp regularly | Weekly active patients; questions per patient | TBD |
| H2 | Adherence improves | Share of doses confirmed vs a baseline | TBD |
| H3 | **Refills come back to the same chemist** | Refill capture vs that shop's usual rate | TBD (the number that sells) |
| H4 | Answers are accurate and safe | Correct answers %; safety incidents | Incidents = 0 |
| H5 | Someone will pay | Chemists' and families' stated + actual willingness to pay | TBD |

## 6. Decisions and open questions
| # | Date | Decision |
|---|---|---|
| SD-1 | 2026-12-12 | B2B2C: free for patients; chemists are the first paying customer and the distribution channel; caregiver premium second. |
| SD-2 | 2026-12-12 | Pharma revenue only behind a strict firewall (no brand bias in answers), if at all. |

- **SQ1** Pilot partners: independent chemists, a regional chain, or a clinic network?
- **SQ2** Pricing unit for chemists: per shop or per active patient?
- **SQ3** Which city or region and languages first?
- **SQ4** Does refill ordering go through the chemist only (no medicine sales by DawaDost)? Recommended: yes.

## 7. Changelog
- **2026-12-12:** Added a standalone HTML deck (docs/strategy-deck.html) built from docs/deck/, because the hosted export wasn't rendering for the user.
- **2026-12-12:** Strategy deck published (14 slides); price placeholders [₹__] on the costs slide until the pilot.
- **2026-12-12:** Created: problem, positioning, B2B2C model, roadmap stages, hypotheses H1–H5, SD-1/SD-2, SQ1–SQ4.

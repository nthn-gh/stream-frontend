# STREAM Therapist Portal — Report Formats & Integration Plan

**Compiled:** 2026-11-24 · **Scope:** what a stroke-rehab report should contain, which standards to follow, and how that maps onto the live STREAM schema (`nthn-gh-STREAM-v2`, read on 2026-11-24).
**Status:** research + proposal only. Nothing in the database or `stream-frontend` was changed.

---

## 1. Bottom line

1. There is **no single mandated stroke-rehab report template**, and I found **no Philippine-specific PT report template** (PRC / PPTA material surfaced only confidentiality and general ethics). The practical reference model is the **APTA documentation framework** (initial evaluation → visit note → re-examination → discharge summary), with progress-report content as described under US Medicare/CMS rules. Treat CMS cadence rules as defaults, not Philippine law.
2. A clinically credible report needs three things STREAM does not store today: **standardized outcome measures**, **explicit goals with progress against each**, and a **signed, immutable snapshot** of what was reported.
3. What STREAM already captures well (session adherence, reps, system-derived accuracy and range of motion, therapist notes, alerts) fits the **visit note** and **adherence/telemonitoring** reports now.
4. System-derived pose accuracy and ROM are **not validated clinical measures**. Keep them structurally separate from clinician-entered standardized scores in every report.

---

## 2. Report types to support

| # | Report | Purpose | Author / signer | Cadence |
|---|---|---|---|---|
| R1 | **Visit / session note (SOAP)** | Record one encounter or reviewed session | Therapist | Per session |
| R2 | **Progress report** | Progress toward each goal; continue / change plan | Licensed therapist | Configurable (CMS default: at least every 10 treatment days) |
| R3 | **Re-evaluation** | Re-administer outcome measures, revise goals/plan | Licensed therapist | On change in status, or scheduled |
| R4 | **Discharge / discontinuation summary** | Close the episode of care | Licensed therapist | Once per episode |
| R5 | **Adherence & telemonitoring summary** | System-generated usage and performance data | System (therapist reviews) | Weekly / monthly |
| R6 | **Patient/caregiver weekly summary** | Plain-language encouragement and next steps | System (therapist can edit) | Weekly (`patients.weekly_reports_enabled` already exists) |

R2–R4 are the clinical-record reports. R5 and R6 are derived views and should never be presented as clinical evaluations.

---

## 3. Required content per report (what the standards say)

### R1 — Visit note, SOAP structure
SOAP = Subjective, Objective, Assessment, Plan. APTA's visit-note elements: patient self-report; specific interventions with frequency/intensity/duration; equipment; changes in impairment, activity limitation and participation status relative to the plan of care; response to interventions including adverse reactions; factors modifying progression (including adherence); communication with others; plan for next visit with objectives, progression parameters and precautions. Style guidance: concise, specific, past tense, avoid hedging words.

### R2 — Progress report
Elements described for CMS: reporting period, reporting date, objective report of the patient's statements, objective measurements, **assessment of progress toward each goal**, a **decision to continue or change the plan**, and **any goal changes**. A therapist (not an assistant) must complete the assessment and decision parts. A progress report is not a re-evaluation and shouldn't be labeled as one.

### R3 — Re-evaluation
Selected examination components that update functional status, interpretation of findings, revised goals and a revised plan of care that lines up with those goals.

### R4 — Discharge summary
APTA: current physical/functional status; degree of goals achieved and reasons any were not; discharge plan (home program, referrals, follow-up recommendations, family/caregiver training, equipment). Also note if the patient stopped attending against advice, and the number of visits completed. Under CMS, a discharge summary includes everything a progress report does, plus treatment since the last progress report and the therapist's confirmation.

### R5 / R6 — Derived reports
No clinical standard governs these. Use US remote-therapeutic-monitoring (RTM) concepts only as **metric ideas** (e.g. days with data in a 30-day window; the US threshold is 16 days). The CPT codes themselves are US billing and don't apply to the Philippines.

---

## 4. Outcome measures to expect in stroke reports

A 2020 international Delphi (33 experts, 18 countries) proposed a clinical core set for motor rehabilitation after stroke:
- **Upper limb:** Fugl-Meyer Motor Assessment, Action Research Arm Test
- **Lower limb:** Fugl-Meyer, 10-Meter Walk Test, Timed Up and Go, Berg Balance Scale
- **ADL / stroke-specific:** NIHSS, and Barthel Index or Functional Independence Measure
- **Across ICF domains:** Stroke Impact Scale
- Suggested time points (acute-focused): days 2±1 and 7; weeks 2, 4, 12; 6 months.

Other anchors worth knowing:
- **modified Rankin Scale (0–6)** is the standard global disability grade, and the **Barthel Index** is the standard basic-ADL scale; both are widely used together.
- **StrokEDGE** (APTA Neurology) grades measures by setting and acuity; Fugl-Meyer UE/LE are recommended primary motor outcomes for chronic stroke.
- **ICF** (WHO) is the organizing frame: body functions, body structures, activities & participation, environmental factors. The Brief ICF Core Set for stroke has 18 categories; the Comprehensive set has 130. Use ICF as the *section grouping* in reports, not as something to code exhaustively.
- AHA/ASA 2016 stroke rehab guideline says a complete assessment covers multiple function areas, including motor impairment and ADLs, communication and cognition.

**Design implication:** the portal should let a therapist *enter* these scores (with date, side, and who assessed). STREAM cannot compute them from camera data.

---

## 5. Mapping to the live STREAM schema

Read from `nthn-gh-STREAM-v2` on 2026-11-24 (11 patients, 63 sessions, 63 session_logs, 6 session_notes, 9 progress_metrics).

| Report element | STREAM source | Status |
|---|---|---|
| Patient identity, age | `patients.name, age` | Available (no DOB or sex) |
| Diagnosis | `patients.stroke_type, condition` (free text) | Partial |
| Stroke onset date, affected side | — | **Missing** |
| Therapist, licence, verification | `therapist_profiles.name, clinic_name, license_number, verification_status` | Available (use for signature block) |
| Prescribed plan, dates | `exercise_plans`, `plan_exercises` (sets, reps, ROM min/max) | Available |
| Sessions delivered | `sessions` (`status`, `started_at`, `completed_at`, `duration_seconds`) | Available — **filter `status='completed'`** |
| Reps, accuracy, ROM per exercise | `session_logs` (`reps_completed`, `accuracy_score`, `range_of_motion`) | Available (system-derived) |
| Adherence | derive from `sessions` vs prescribed schedule | Derivable; `patients.adherence_rate` is a stored int whose write path is unverified |
| Therapist narrative | `session_notes.note` (single free-text field) | Partial — not SOAP-structured |
| Alerts / missed sessions | `alerts` | Available (still hand-seeded per earlier audit) |
| Patient-reported pain, adverse events | — | **Missing** |
| Standardized outcome scores | — | **Missing** |
| Goals and progress per goal | — | **Missing** |
| Episode of care (start, discharge, reason) | — | **Missing** (enrolled_date only) |
| Signed, immutable report record | — | **Missing** |
| Audit trail | `admin_audit_log` (admin actions only today) | Extend to report events |

**Data-quality cautions (from project working practices):**
- Trace each metric to its write path before reporting it. `progress_metrics` has only 9 rows against 63 sessions, so it should not be the source of trend charts; compute from `sessions` + `session_logs`.
- Abandoned sessions exist (`in_progress`, `paused`, `cancelled`); reports must count completed sessions only.
- `sessions` and `session_logs` are currently 1:1, so per-set figures can't be reported.

---

## 6. Proposed schema additions (not applied)

Follow the established review-before-apply, verify-after-apply process; ship each as its own migration with embedded verification queries.

1. **`outcome_measures`** — catalog: code, name, min/max score, direction (higher is better), ICF domain, optional MCID.
2. **`outcome_assessments`** — patient, measure, score, subscores (jsonb), assessed_on, assessed_by (therapist), side, notes.
3. **`patient_goals`** — patient, description, linked measure (optional), baseline, target, target_date, status, achieved_at.
4. **`episodes_of_care`** — patient, start, end, discharge_reason; plus `patients.stroke_onset_date` and `affected_side`.
5. **`session_notes`** — add nullable `subjective`, `objective`, `assessment`, `plan`, `pain_score`, `adverse_event`; keep `note` for legacy rows.
6. **`reports`** — patient, therapist, type (R1–R6), period_start/end, status (`draft`/`final`), `content` jsonb snapshot, template_version, signed_at, signed_by, content_hash, optional PDF storage path. Final rows become immutable (trigger or RLS), and corrections are new versions.

RLS: reports readable/writable only by the assigned therapist (`patients.therapist_id`) and admins. Hold back any policy you can't verify, as with the earlier messages policy.

---

## 7. Layout and design-system alignment

Use the locked tokens; no new tokens.
- **Page:** A4 portrait, 16–24 mm margins; screen view uses the 1160px content width.
- **Type:** DM Sans; H1 36 → report title only; H2 30 → report sections; H3 24 / H4 20 → subsections; body 16/24; table text 14; caption 12. Sequential heading levels, no skips.
- **Header block (every report):** clinic name, report title, patient name + age, report type, period, generated date, status badge (Draft / Final).
- **Section order (R2 example):** Summary → Goals & progress (table) → Outcome measures (baseline / previous / current / change) → Session data (system-derived, labelled) → Therapist assessment → Plan → Signature block.
- **System-derived data:** put it in its own labelled section ("Recorded by STREAM, estimated from camera tracking") and never merge it into the outcome-measures table.
- **Charts:** always paired with a data table; don't rely on color alone; use the contrast-fixed tokens, and avoid `#0EA5E9` for text.
- **Footer:** "Confidential — contains personal health information", page X of Y, report ID.
- **Language:** English first; Filipino for R6 if the patient app's language selector is built.

---

## 8. Export and accessibility

| Approach | Pros | Cons |
|---|---|---|
| Browser print with an `@page` A4 stylesheet | Real text, uses the app's own CSS, no new dependency | Quality varies by browser |
| `pdfmake` (client-side, declarative) | Selectable text, structured tables | Separate layout from the HTML view; tagged-PDF/PDF-UA support not verified |
| `html2pdf.js` | Fastest | Image-based output with limited CSS support; poor for accessibility |
| Puppeteer/Playwright (server-side) | Full CSS fidelity | Needs a server; not verified to fit Supabase Edge Functions |

**Recommendation:** make the **HTML report view the primary, accessible version** (semantic headings, tables with header cells, text alternatives for charts), offer print-to-PDF with the stylesheet, and add `pdfmake` download only if a downloadable file is needed. Document that PDF/UA conformance is **not claimed** unless it's tested with a checker (e.g., Acrobat or PAC). PDF/UA essentials: tagged structure, sequential headings, header cells on data tables, alt text, real text, document title and language.

---

## 9. Interoperability (optional, later)

FHIR maps cleanly if the `reports.content` snapshot is structured: **DiagnosticReport** (the report) → `result` references **Observation** resources (each outcome score), `basedOn` a **CarePlan**. The Philippine Core FHIR IG (UP Manila National TeleHealth Center, DOH-guided) is still a **draft** and its own page says it's not for public consumption, so don't build against it yet; just avoid design choices that block a later export.

---

## 10. Privacy and governance

- Health data is sensitive personal information under the Data Privacy Act (RA 10173). Reports should be generated only for assigned patients, stored in a private bucket with signed URLs, watermarked confidential, and logged (generate / view / export) to an audit table.
- The PPTA Code of Ethics (Section 5) requires confidentiality of patient matters, with exceptions for justice, public health or public safety.
- I did not verify specific NPC or DOH obligations for a capstone deployment; confirm with your adviser and the ethics review before real patient data enters reports. Bills before Congress that I saw (PT practice acts) are proposals, not enacted law.

---

## 11. Phased plan

| Phase | Deliverable | Schema change |
|---|---|---|
| 1 | R5 adherence/telemonitoring + R1 visit view from existing data; completed-only filter; HTML + print stylesheet | None |
| 2 | Structured SOAP notes, goals, outcome-measure entry, episodes of care | Items 1–5 in §6 |
| 3 | R2/R3/R4 generation, therapist sign-off, immutable `reports` snapshots, audit events | Item 6 |
| 4 | R6 patient summary, optional `pdfmake` download, optional FHIR export | None / minor |

## 12. Decisions needed from Nathan

1. Which reports are in scope for the defense demo (suggest R1, R2, R4, R5)?
2. Progress-report cadence default (10 sessions, 30 days, or per plan)?
3. Who signs — only `verification_status = 'verified'` therapists?
4. Do patients receive R6, and in which language?
5. Is a downloadable PDF required, or is the print/HTML version enough?

---

## Sources
- [APTA — Guidelines: Documentation of Patient/Client Management](https://www.apta.org/siteassets/pdfs/policies/guidelines-documentation-patient-client-management.pdf)
- [APTA — Conclusion of the episode of care summary](https://apta.org/your-practice/documentation/defensible-documentation/elements-within-the-patientclient-management-model/conclusion-of-the-episode-of-care-summary)
- [WebPT — PT progress notes and discharge summaries (CMS elements)](https://www.webpt.com/blog/how-to-write-physical-therapy-progress-notes-and-discharge-summaries)
- [Texas PT/OT board — discharge summary contents](https://ptot.texas.gov/3-what-must-be-in-the-discharge-summary)
- [Physiopedia — SOAP notes](https://www.physio-pedia.com/SOAP_Notes)
- [Pohl et al. 2020 — Core set of outcome measures for motor rehab after stroke (Frontiers in Neurology)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7496361)
- [Bushnell et al. — Chronic stroke outcome measures (StrokEDGE-screened)](https://pmc.ncbi.nlm.nih.gov/articles/PMC5289112)
- [AHA/ASA 2016 Guidelines for Adult Stroke Rehabilitation and Recovery](https://pubmed.ncbi.nlm.nih.gov/27145936/)
- [AHA/ASA — Key recommendations for assessment](https://www.stroke.org/-/media/Stroke-Files/Stroke-Resource-Center/Recovery/Provider-Focused/Adult-Stroke-Rehabilitation-and-Recovery-Guidelines-Key-Recommendations-for-Assessment-ucm_496012.pdf)
- [ICF Core Sets for stroke (Geyh et al. 2004)](https://eprints.soton.ac.uk/342057/)
- [StrokEngine — Modified Rankin Scale](https://strokengine.ca/en/assessments/modified-rankin-scale-mrs/)
- [Kim et al. 2020 — MBI and mRS cut-offs](https://pmc.ncbi.nlm.nih.gov/articles/PMC6988933)
- [APTA — RTM practice advisory](https://www.apta.org/contentassets/95321a10e951408db650e2f19b96699f/rtm-practice-advisory-final_7_2025.docx.pdf)
- [HL7 FHIR — DiagnosticReport](https://hl7.org/fhir/R4/DiagnosticReport)
- [Draft PH Core FHIR IG](https://build.fhir.org/ig/niccoreyes/ph-core/)
- [Chambers — Digital healthcare 2023, Philippines](https://practiceguides.chambers.com/practice-guides/digital-healthcare-2023/philippines)
- [PPTA Code of Ethics](https://www.philpta.org/code-of-ethics-of-ppta)
- [Nutrient — HTML to PDF in JavaScript, six libraries compared](https://www.nutrient.io/blog/html-to-pdf-in-javascript)
- [DAISY — Accessible PDF / PDF/UA](https://daisy.org/?p=6636)
- [Deque — PDF accessibility checklist](https://www.deque.com/?p=46128)

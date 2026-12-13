/**
 * The "How progress is measured" wording shown on the patient profile (Sessions and Progress tabs).
 * It lives in this one file so the thesis (Chapter 3) can quote it exactly. It describes only what the
 * patient app saves (STREAM: AccuracyScorer.kt, ExerciseSessionViewModel.completeSession); if the
 * app's scoring changes, change this text in the same task.
 */
export interface MeasurementItem {
  term: string
  text: string
}

export const PROGRESS_MEASUREMENT = {
  title: 'How progress is measured',
  intro:
    'Every number here is saved by the patient’s phone when a session ends. The portal only displays it; it does not estimate or fill in anything.',
  items: [
    {
      term: 'Reps',
      text:
        'The repetitions the phone counted, shown against the sets × reps in the exercise plan, for example "27 / 30 reps (3 × 10)". The plan figures are the plan’s current settings, not a copy from the day of the session.',
    },
    {
      term: 'Accuracy',
      text:
        'A 0 to 100 score for movement size against the plan’s range-of-motion target, averaged over counted reps. It is not a clinical measure of form accuracy. It is shown only when the plan has a range-of-motion target: with no target the phone has nothing to compare against and gives the full score, so the portal shows "No ROM target set" instead. It is also not shown when no reps were counted. Whether a target was set is checked against the plan as it is now.',
    },
    {
      term: 'Rule-check status',
      text:
        'For newer sessions, the phone also saves whether its calibration and movement rules support reading that score. A limited or unavailable result is left out of the accuracy chart and the table explains why. Older sessions say "Not assessed" because they have no saved rule-check status; their scores keep the earlier display rules. These app checks are not independent clinical validation. Person check: the app checks that one face is in view during reps; it does not identify the patient — confirm identity from the session video.',
    },
    {
      term: 'Range of motion (ROM)',
      text:
        'The largest single movement, in degrees from the starting position, that the camera saw at any moment in the session. It is one peak value, not an average, and it is shown exactly as saved. It can include tracking spikes (for example when a joint is briefly lost or the arm leaves the frame), so check unusually high values against what you saw in the clinic.',
    },
    {
      term: 'Score (Overview page)',
      text:
        'The share of the target reps the patient completed. It is a different measure from Accuracy.',
    },
    {
      term: 'Not finished',
      text:
        'A session the patient started but did not complete, for example because the app was closed. It is listed so you can see it happened. It has no accuracy or range of motion and is left out of the charts.',
    },
  ] as MeasurementItem[],
  footnote:
    'Charts show one point per completed session, in date order and evenly spaced (not to a calendar scale). Times are Philippine time (Asia/Manila).',
} as const

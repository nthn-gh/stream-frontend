export const adminSections = [
  {
    value: 'overview',
    label: 'Overview',
    subtitle: 'Review therapist access, patient assignments and platform activity.',
  },
  {
    value: 'therapists',
    label: 'Therapists',
    subtitle: 'Verify credentials and manage access to patient records.',
  },
  {
    value: 'patients',
    label: 'Patients',
    subtitle: 'Assign patients to verified, active therapists.',
  },
  {
    value: 'audit',
    label: 'Audit log',
    subtitle: 'Review account changes and patient assignments, newest first.',
  },
]

export function getAdminSection(tab: unknown) {
  return adminSections.find(({ value }) => value === tab) ?? adminSections[0]!
}

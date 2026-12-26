// Where each help button goes: the heading of the user guide
// (showtrak.co.uk/docs/timers) that covers the window the button is in. An
// empty heading is the top of the guide.
//
// The guide is written for the stable release, in the ShowTrakPortal repo
// (public/docs/timers.md). A copy of the app keeps its links for as long as it
// is installed, so a heading named here has to keep its address: the Portal's
// tests/docsAppLinks.test.js lists them and fails when one goes. Add a new link
// there too.
//
// Questions, About and Keyboard Shortcuts (which is itself the reference) have
// no help button.
export const HELP_HEADINGS = {
  Guide: '',
  GettingStarted: 'getting-started',
  AppUpdate: 'updates',
  GroupEditor: 'group-settings',
  GroupManager: 'manage-groups',
  OscReference: 'osc-control',
  Preferences: 'preferences',
  SoundLibrary: 'sounds',
  TimerEditor: 'timer-settings',
  WebDashboard: 'web-dashboard',
} as const;

// The Preferences tabs, by their settings group's Name.
export const SETTINGS_HELP_HEADINGS: Readonly<Record<string, string>> = {
  Machine: 'machine-settings',
  Layout: 'layout',
  Alerts: 'alerts',
  Web: 'web-dashboard-settings',
  OSC: 'osc-settings',
};

/** The heading for the Preferences tab that is open. */
export function SettingsHelpHeading(Tab: string | null): string {
  return SETTINGS_HELP_HEADINGS[Tab ?? ''] ?? HELP_HEADINGS.Preferences;
}

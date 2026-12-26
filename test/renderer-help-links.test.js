const test = require('node:test');
const assert = require('node:assert/strict');

// src/UI/js/app/lib/help-links.ts: which heading of the user guide each help
// button opens. That the headings exist is checked in the ShowTrakPortal repo,
// which has the guide (tests/docsAppLinks.test.js).
const {
  HELP_HEADINGS,
  SETTINGS_HELP_HEADINGS,
  SettingsHelpHeading,
} = require('../dist-test/UI/js/app/lib/help-links.js');
const { Groups } = require('../dist/Modules/SettingsManager/DefaultSettings.js');

test('every Preferences tab has its own heading', () => {
  assert.deepEqual(
    Object.keys(SETTINGS_HELP_HEADINGS).sort(),
    Groups.map((Group) => Group.Name).sort()
  );
  assert.equal(SettingsHelpHeading('Web'), 'web-dashboard-settings');
});

test('Preferences with no tab, or one added later, opens its own heading', () => {
  assert.equal(SettingsHelpHeading(null), 'preferences');
  assert.equal(SettingsHelpHeading('Something New'), 'preferences');
});

test('every heading is one the main process accepts', () => {
  const Headings = [...Object.values(HELP_HEADINGS), ...Object.values(SETTINGS_HELP_HEADINGS)];
  for (const Heading of Headings) {
    if (Heading !== HELP_HEADINGS.Guide) assert.match(Heading, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');

// The GitHub Actions workflows: .github/workflows/ci.yml (lint, format,
// typecheck, then the tests on every shipping platform) and
// build-and-draft-release.yml, which starts the build and release pipeline the
// ShowTrak desktop apps share (.github/workflows/electron-release.yml in
// ShowTrak-Protocol). The pipeline has its own specs there, which run its
// steps; what is checked here is this app's part: how the Build workflow is
// started, what it hands the pipeline, and that the app has what the pipeline
// reads from it.
//
// Parsed crudely as text: the workflows are ours and Prettier-formatted, so
// splitting on job and step indentation is enough, and no YAML dependency is
// needed.
const { readText, exists } = require('./helpers/ui-source');
const { IsPrereleaseVersion } = require('@showtrak/protocol/runtime');
const Package = require('../package.json');

const CI = readText('.github', 'workflows', 'ci.yml');
const RELEASE = readText('.github', 'workflows', 'build-and-draft-release.yml');

/** Job name -> the job's text, for the jobs under `jobs:` (two-space indent). */
function jobs(Workflow) {
  const Body = Workflow.slice(Workflow.indexOf('\njobs:\n') + 7);
  const Out = new Map();
  let Name = null;
  for (const Line of Body.split('\n')) {
    const Header = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(Line);
    if (Header) {
      Name = Header[1];
      Out.set(Name, '');
    } else if (Name) {
      Out.set(Name, `${Out.get(Name)}${Line}\n`);
    }
  }
  return Out;
}

/** A job's steps, each as its own text. */
function steps(JobText) {
  return JobText.split(/\n(?= {6}- )/).filter((Step) => /^ {6}- /.test(Step.replace(/^\n/, '')));
}

const CI_JOBS = jobs(CI);
const RELEASE_JOBS = jobs(RELEASE);

// --- ci.yml -----------------------------------------------------------------------

test('CI runs on every push and pull request, and once (not twice) for Dependabot', () => {
  // A Dependabot branch is tested by its pull request. Its pushes are left
  // out, or every Dependabot commit runs the whole matrix twice.
  assert.match(
    CI,
    /^on:\n {2}push:\n(?: {4}#[^\n]*\n)* {4}branches-ignore: \['dependabot\/\*\*'\]\n {2}pull_request:\n/m
  );
});

test('main and the beta lines keep a CI run for every commit', () => {
  // The release gate waits for the run of one exact commit, so the next push
  // must not cancel it. Every other branch keeps only its newest run.
  const Concurrency =
    /^concurrency:\n(?: {2}#[^\n]*\n)* {2}group: ([^\n]+)\n {2}cancel-in-progress: true$/m.exec(CI);
  assert.ok(Concurrency, 'no concurrency group');
  assert.match(Concurrency[1], /github\.ref == 'refs\/heads\/main'/);
  assert.match(Concurrency[1], /startsWith\(github\.ref, 'refs\/heads\/beta\/'\)/);
  assert.match(Concurrency[1], /&& github\.sha \|\| 'head'/);
});

test('CI lints, checks formatting and typechecks with the package scripts', () => {
  const Quality = [...CI_JOBS.values()].find((Job) => /npm run lint/.test(Job));
  assert.ok(Quality, 'no job runs npm run lint');
  for (const Script of ['lint', 'format:check', 'typecheck']) {
    assert.match(
      Quality,
      new RegExp(`run: npm run ${Script.replace(':', '\\:')}\\s*$`, 'm'),
      Script
    );
    assert.ok(Package.scripts[Script], `package.json has no "${Script}" script`);
  }
});

test('CI runs the tests on Linux (x64 and ARM64), macOS and Windows without cancelling the others', () => {
  const Test = [...CI_JOBS.values()].find((Job) => /run: npm test\s*$/m.test(Job));
  assert.ok(Test, 'no job runs npm test');
  const Matrix = /os:\s*\[([^\]]+)\]/.exec(Test);
  assert.ok(Matrix, 'the test job has no os matrix');
  assert.deepEqual(
    Matrix[1]
      .split(',')
      .map((S) => S.trim())
      .sort(),
    ['macos-latest', 'ubuntu-24.04-arm', 'ubuntu-latest', 'windows-latest']
  );
  assert.match(Test, /runs-on: \$\{\{ matrix\.os \}\}/);
  assert.match(Test, /fail-fast: false/);
});

test('every CI job has a timeout, so a hung test cannot run for six hours', () => {
  for (const [Name, Job] of CI_JOBS) assert.match(Job, /timeout-minutes: \d+/, Name);
});

test('every CI checkout fetches the shared submodule recursively', () => {
  let Checkouts = 0;
  for (const [Name, Job] of CI_JOBS) {
    for (const Step of steps(Job).filter((S) => /uses: actions\/checkout@/.test(S))) {
      assert.match(Step, /submodules: recursive/, `${Name}: a checkout without the submodule`);
      Checkouts += 1;
    }
  }
  assert.equal(Checkouts, CI_JOBS.size);
});

test('Windows test runners keep LF line endings, set before the checkout', () => {
  const Test = [...CI_JOBS.values()].find((Job) => /run: npm test\s*$/m.test(Job));
  const Steps = steps(Test);
  const Autocrlf = Steps.findIndex((S) => /git config --global core\.autocrlf false/.test(S));
  const Checkout = Steps.findIndex((S) => /uses: actions\/checkout@/.test(S));
  assert.ok(Autocrlf >= 0, 'no autocrlf step');
  assert.ok(Autocrlf < Checkout, 'autocrlf must be set before checking out');
  assert.match(Steps[Autocrlf], /if: runner\.os == 'Windows'/);
});

// --- build-and-draft-release.yml ---------------------------------------------------

/** The lines of a block (a key and what is indented under it), without comments. */
function block(Text, Indent, Key) {
  const Pad = ' '.repeat(Indent);
  const Match = new RegExp(`^${Pad}${Key}:\\n((?:${Pad} +.*\\n|\\n)*)`, 'm').exec(`${Text}\n`);
  assert.ok(Match, `no ${Key} block`);
  return Match[1]
    .split('\n')
    .map((Line) => Line.trim())
    .filter((Line) => Line && !Line.startsWith('#'));
}

const APPLE_SECRETS = [
  'MACOS_CERT_P12_BASE64',
  'MACOS_CERT_PASSWORD',
  'APPLE_SIGN_IDENTITY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER_ID',
  'APPLE_API_PRIVATE_KEY',
];

test('the Build workflow is the shared release pipeline, called at ShowTrak-Protocol main', () => {
  assert.deepEqual([...RELEASE_JOBS.keys()], ['build']);
  assert.match(
    RELEASE_JOBS.get('build'),
    /^ {4}uses: ShowTrak\/ShowTrak-Protocol\/\.github\/workflows\/electron-release\.yml@main$/m
  );
  // Nothing is built or released by steps of this file's own.
  assert.doesNotMatch(RELEASE, /^\s*(steps|runs-on):/m);
});

test('a release is started by hand, with the macOS variant and what to do with the build', () => {
  const Trigger = RELEASE.slice(RELEASE.indexOf('\non:\n'), RELEASE.indexOf('\npermissions:\n'));
  assert.deepEqual(
    [...Trigger.matchAll(/^ {2}([a-z_]+):/gm)].map((M) => M[1]),
    ['workflow_dispatch']
  );
  assert.deepEqual(
    [...Trigger.matchAll(/^ {6}([a-z_]+):$/gm)].map((M) => M[1]),
    ['macos_variant', 'release']
  );
  assert.deepEqual(
    block(Trigger, 6, 'macos_variant').filter((Line) => Line.startsWith('- ')),
    ['- unsigned', '- signed', '- signed-notarized']
  );
  assert.deepEqual(
    block(Trigger, 6, 'release').filter((Line) => Line.startsWith('- ')),
    ['- none', '- draft', '- publish']
  );
});

test('a published version cannot be rebuilt in place: there is nothing to tick for it', () => {
  // The pipeline stops a run for a version that is already out. The way to
  // replace a release is a new version number.
  assert.doesNotMatch(RELEASE, /republish/i);
});

test("the pipeline gets both choices, and what is particular to this app's build", () => {
  assert.deepEqual(block(RELEASE_JOBS.get('build'), 4, 'with'), [
    'macos_variant: ${{ inputs.macos_variant }}',
    'release: ${{ inputs.release }}',
    // A compiler, for sqlite3 on ARM64, which has no prebuilt binary.
    'linux_packages: build-essential',
    // Timers takes no part in the Server and Client end-to-end checks.
    'e2e: none',
  ]);
});

test('the pipeline is given the Apple signing secrets by name, and no others', () => {
  assert.deepEqual(
    block(RELEASE_JOBS.get('build'), 4, 'secrets'),
    APPLE_SECRETS.map((Name) => `${Name}: \${{ secrets.${Name} }}`)
  );
  assert.doesNotMatch(RELEASE, /secrets: inherit/);
});

test('the pipeline may create the release and re-run a failed CI run, and no more', () => {
  assert.match(RELEASE, /^permissions:\n {2}contents: write$/m);
  assert.deepEqual(block(RELEASE_JOBS.get('build'), 4, 'permissions'), [
    'actions: write',
    'contents: write',
  ]);
});

test('only one release run per branch at a time, and a waiting one is not cancelled', () => {
  assert.match(
    RELEASE,
    /^concurrency:\n {2}group: release-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: false$/m
  );
});

test('a run whose failed jobs never got a runner is started again', () => {
  // .github/workflows/rerun-unstarted.yml names the workflows it watches.
  const Rerun = readText('.github', 'workflows', 'rerun-unstarted.yml');
  const Watched =
    /^ {2}workflow_run:\n {4}workflows: \[([^\]]+)\]\n {4}types: \[completed\]$/m.exec(Rerun);
  assert.ok(Watched, 'rerun-unstarted.yml does not run when a workflow completes');
  const Names = [CI, RELEASE].map((Workflow) => /^name: (.+)$/m.exec(Workflow)[1]);
  assert.deepEqual(
    Watched[1].split(',').map((S) => S.trim()),
    Names
  );
  assert.match(Rerun, /^permissions:\n {2}actions: write$/m);
  // First attempt only, or a run that can never get a runner would loop.
  assert.match(Rerun, /github\.event\.workflow_run\.run_attempt == 1/);
  assert.match(Rerun, /gh run rerun "\$RUN_ID" --failed/);
});

test('the app has what the pipeline reads from it', () => {
  // The Node version to build with, the build itself, and the check of the
  // Linux packages, all at the commit being built.
  assert.match(readText('.nvmrc').trim(), /^\d+$/);
  assert.equal(typeof Package.scripts.make, 'string');
  assert.ok(exists('scripts', 'check-linux-packages.sh'), 'the check script is missing');
  // The release is tagged with the version and titled with the product name,
  // and the macOS zip the updater downloads is named after the product.
  assert.match(Package.version, /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/);
  assert.equal(Package.productName.replace(/\s+/g, '-'), 'ShowTrak-Timers');
  // Its CI gate waits for a run of ci.yml on the commit.
  assert.match(CI, /^name: CI$/m);
});

test("the pipeline's pre-release test agrees with the updater's for this version", () => {
  // The pipeline treats any "-" in the version as a pre-release; the update
  // channels use the semver pre-release part. They must agree for the version
  // shipping.
  assert.equal(Package.version.includes('-'), IsPrereleaseVersion(Package.version));
});

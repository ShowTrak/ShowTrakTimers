// `npm test`: run the suite with no ShowTrak Timers application data, several
// test files at a time, through shared/scripts/run-isolated-tests.js (shared
// with ShowTrak Server; how it works and what it guarantees is described
// there). Every test file gets an empty home (HOME and the Windows/XDG
// equivalents) and an empty temp folder of its own, so no test can read or
// migrate a real ShowTrak Timers database, and nothing a test creates in
// os.tmpdir() stays on the machine.
//
// Test files or glob patterns replace the suite (`npm test --
// test/show-file.test.js`); options go to node for every test file (`npm test
// -- --test-name-pattern=...`); `npm test -- --test-concurrency=1` runs one
// file at a time.
//
// Not named test-*.js: that matches node --test's default file pattern.
require('../shared/scripts/run-isolated-tests').main();

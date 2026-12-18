import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
const match = indexHtml.match(/\/\/ PURE_CORE_START([\s\S]*?)\/\/ PURE_CORE_END/);
if (!match) {
  throw new Error('Could not locate PURE_CORE_START..PURE_CORE_END in index.html');
}

const context: Record<string, any> = { URL, URLSearchParams };
vm.runInNewContext(`${match[1]}\nthis.BIRTHDAY_CORE = BIRTHDAY_CORE;`, context);
const CORE = context.BIRTHDAY_CORE;

test('IST countdown calculates days, hours, minutes, seconds accurately', () => {
  const targetMs = Date.parse('2026-12-20T00:00:00+05:30');
  // Exactly 2 days, 3 hours, 4 minutes, 5 seconds before midnight IST
  const diffMs = ((2 * 86400) + (3 * 3600) + (4 * 60) + 5) * 1000;
  const parts = CORE.getCountdownParts(targetMs - diffMs, targetMs);
  assert.equal(parts.isUnlocked, false);
  assert.equal(parts.days, '02');
  assert.equal(parts.hours, '03');
  assert.equal(parts.minutes, '04');
  assert.equal(parts.seconds, '05');
});

test('countdown clamps at zero at and after unlock timestamp', () => {
  const targetMs = Date.parse('2026-12-20T00:00:00+05:30');
  const atMidnight = CORE.getCountdownParts(targetMs, targetMs);
  assert.equal(atMidnight.isUnlocked, true);
  assert.equal(atMidnight.days, '00');
  assert.equal(atMidnight.hours, '00');
  assert.equal(atMidnight.minutes, '00');
  assert.equal(atMidnight.seconds, '00');

  const afterMidnight = CORE.getCountdownParts(targetMs + 600000, targetMs);
  assert.equal(afterMidnight.isUnlocked, true);
  assert.equal(afterMidnight.totalMs, 0);
});

test('unlock state persists permanently and never resets once unlocked', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); }
  };
  const targetMs = Date.parse('2026-12-20T00:00:00+05:30');

  // Before midnight: locked
  assert.equal(CORE.isBirthdayUnlocked(targetMs - 5000, targetMs, mockStorage), false);
  // At midnight: unlocks and persists
  assert.equal(CORE.isBirthdayUnlocked(targetMs, targetMs, mockStorage), true);
  assert.equal(store.get('alwmjfy_unlocked_2026'), 'true');
  // Even if checked later with an earlier clock, remains unlocked permanently
  assert.equal(CORE.isBirthdayUnlocked(targetMs - 999999, targetMs, mockStorage), true);
});

test('media parser supports YouTube URLs, direct audio URLs, and empty strings', () => {
  const empty = CORE.parseMediaSource('');
  assert.equal(empty.kind, 'none');
  assert.equal(empty.url, '');
  assert.equal(empty.videoId, null);

  const ytWatch = CORE.parseMediaSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.kind, 'youtube');
  assert.equal(ytWatch.videoId, 'dQw4w9WgXcQ');

  const ytShort = CORE.parseMediaSource('https://youtu.be/abcDEF12345?si=test');
  assert.equal(ytShort.kind, 'youtube');
  assert.equal(ytShort.videoId, 'abcDEF12345');

  const mp3 = CORE.parseMediaSource('https://example.com/song.mp3');
  assert.equal(mp3.kind, 'audio');
  assert.equal(mp3.url, 'https://example.com/song.mp3');
  assert.equal(mp3.videoId, null);
});

test('three-stage music system keeps Song 2 continuous across Memories, Letter, and Gifts', () => {
  assert.equal(CORE.getMusicStageForScreen('countdown', false), 1);
  assert.equal(CORE.getMusicStageForScreen('memories', false), 2);
  assert.equal(CORE.getMusicStageForScreen('letter', false), 2);
  assert.equal(CORE.getMusicStageForScreen('gifts', false), 2);
  assert.equal(CORE.getMusicStageForScreen('cake', false), 2);
  assert.equal(CORE.getMusicStageForScreen('cake', true), 3);
});

test('buildPublicShareUrl strips owner, edit, test, and visitor parameters and hash fragments', () => {
  assert.equal(
    CORE.buildPublicShareUrl('https://example.com/birthday/?owner=1&edit=1&test=1&visitor=1#section'),
    'https://example.com/birthday/'
  );
  assert.equal(
    CORE.buildPublicShareUrl('https://example.com/?utm_source=card&edit=1&owner=1&test=1&visitor=1'),
    'https://example.com/?utm_source=card'
  );
  assert.equal(
    CORE.buildPublicShareUrl('https://example.com/'),
    'https://example.com/'
  );
});

test('buildWhatsAppShareUrl creates valid share link with or without custom name', () => {
  const defaultWa = CORE.buildWhatsAppShareUrl('https://example.com/', '[Her Name]');
  assert.ok(defaultWa.startsWith('https://wa.me/?text='));
  assert.equal(
    decodeURIComponent(defaultWa.replace('https://wa.me/?text=', '')),
    'A Little World Made Just For You ♡ https://example.com/'
  );

  const namedWa = CORE.buildWhatsAppShareUrl('https://example.com/', 'Aanya');
  assert.equal(
    decodeURIComponent(namedWa.replace('https://wa.me/?text=', '')),
    'A Little World Made Just For You for Aanya ♡ https://example.com/'
  );
});

test('IST date and time helpers round-trip cleanly and guard invalid input', () => {
  const parts = CORE.formatISTDateTimeParts('2026-12-20T00:00:00+05:30');
  assert.equal(parts.date, '2026-12-20');
  assert.equal(parts.time, '00:00');

  const customParts = CORE.formatISTDateTimeParts('2027-03-14T19:45:00+05:30');
  assert.equal(customParts.date, '2027-03-14');
  assert.equal(customParts.time, '19:45');

  assert.equal(CORE.combineISTDateTime('2027-03-14', '19:45'), '2027-03-14T19:45:00+05:30');
  assert.equal(CORE.combineISTDateTime('bad-date', 'bad-time'), '2026-12-20T00:00:00+05:30');
});

test('countdown never allows bypass before target time and unlocks only at midnight IST', () => {
  const targetMs = Date.parse('2026-12-20T00:00:00+05:30');
  const beforeMs = targetMs - 86400000;
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); }
  };

  // Even if testingMode, ?test=1, or sessionTestActive are passed, ENTER button must NOT appear early
  const bypassAttempt = CORE.getCountdownScreenState({
    nowMs: beforeMs,
    targetMs,
    storage: mockStorage,
    testingMode: true,
    urlTestParam: true,
    sessionTestActive: true
  });
  assert.equal(bypassAttempt.showCountdown, true);
  assert.equal(bypassAttempt.showEnterButton, false);
  assert.equal(bypassAttempt.isTestingBypass, false);
  assert.equal(bypassAttempt.showUnlockedMessage, false);
  assert.equal(bypassAttempt.trulyUnlocked, false);
  assert.equal(store.get('alwmjfy_unlocked_2026'), undefined);

  // At midnight: natural unlock reveals ENTER button permanently
  const unlocked = CORE.getCountdownScreenState({
    nowMs: targetMs,
    targetMs,
    storage: mockStorage,
    testingMode: false
  });
  assert.equal(unlocked.showCountdown, false);
  assert.equal(unlocked.showEnterButton, true);
  assert.equal(unlocked.showUnlockedMessage, true);
  assert.equal(unlocked.isTestingBypass, false);
  assert.equal(store.get('alwmjfy_unlocked_2026'), 'true');
});

test('injectConfigIntoHtml bakes saved edits and uploaded photos into standalone HTML safely', () => {
  const customConfig = {
    testingMode: false,
    girlfriendName: 'Meera',
    unlockDateIST: '2026-12-20T00:00:00+05:30',
    countdown: {
      title: 'Happy Birthday Meera',
      subtitle: 'Counting every moment',
      beforeDateNote: 'Unlocks on 20 December 2026 at 12:00 AM IST',
      unlockedMessage: 'Ready!',
      unlockedButtonText: 'ENTER YOUR SURPRISE'
    },
    bouquet: {
      title: 'Rose Bouquet',
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      message: 'Flowers for you </script>'
    }
  };

  const exported = CORE.injectConfigIntoHtml(indexHtml, customConfig);
  assert.ok(exported.includes('"girlfriendName": "Meera"'));
  assert.ok(exported.includes('"title": "Happy Birthday Meera"'));
  assert.ok(exported.includes('"testingMode": false'));
  assert.ok(exported.includes('data:image/jpeg;base64,/9j/4AAQ'));
  assert.ok(exported.includes('<\\/script>'));
  assert.ok(exported.includes('END OF EDIT YOUR BIRTHDAY CONTENT SECTION'));
});

test('shouldShowOwnerControls hides Edit button and editing controls from public Visitor View', () => {
  // Public Visitor View hides Edit Website across all hosts unless explicit private owner params are used
  for (const host of ['ais-dev-abc123.run.app', 'localhost', 'ais-pre-abc123.run.app', 'herbirthday.com']) {
    const visitor = CORE.shouldShowOwnerControls({ hostname: host, search: '', publishedVisitorMode: false });
    assert.equal(visitor.showBar, false);
    assert.equal(visitor.openEditor, false);
  }

  // Exported HTML always hides owner controls even if ?owner=1 or ?edit=1 is appended
  const exportedOwner = CORE.shouldShowOwnerControls({ hostname: 'localhost', search: '?owner=1', publishedVisitorMode: true });
  assert.equal(exportedOwner.showBar, false);
  assert.equal(exportedOwner.openEditor, false);

  const exportedEdit = CORE.shouldShowOwnerControls({ hostname: 'ais-pre-abc123.run.app', search: '?edit=1', publishedVisitorMode: true });
  assert.equal(exportedEdit.showBar, false);
  assert.equal(exportedEdit.openEditor, false);

  // Explicit ?owner=1 / ?edit=1 remains available privately on non-exported copy
  const explicitOwner = CORE.shouldShowOwnerControls({ hostname: 'ais-dev-abc123.run.app', search: '?owner=1', publishedVisitorMode: false });
  assert.equal(explicitOwner.showBar, true);
  assert.equal(explicitOwner.openEditor, false);

  const explicitEdit = CORE.shouldShowOwnerControls({ hostname: 'ais-dev-abc123.run.app', search: '?edit=1', publishedVisitorMode: false });
  assert.equal(explicitEdit.showBar, true);
  assert.equal(explicitEdit.openEditor, true);

  // Explicit ?visitor=1 overrides everything
  const visitorOverride = CORE.shouldShowOwnerControls({ hostname: 'localhost', search: '?edit=1&visitor=1', publishedVisitorMode: false });
  assert.equal(visitorOverride.showBar, false);
  assert.equal(visitorOverride.openEditor, false);
});

test('countdown stays locked on Dec 19 11:59 PM IST and unlocks exactly at midnight Sunday Dec 20 2026 IST', () => {
  const targetMs = Date.parse('2026-12-20T00:00:00+05:30');
  // Verify target timestamp corresponds to Sunday, Dec 20, 2026 00:00:00 Asia/Kolkata
  const istDay = new Date(targetMs).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  assert.equal(istDay, 'Sunday, December 20, 2026');

  const dec19_2359 = Date.parse('2026-12-19T23:59:00+05:30');
  const dec19_235959 = Date.parse('2026-12-19T23:59:59+05:30');
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); }
  };

  const stateAt2359 = CORE.getCountdownScreenState({ nowMs: dec19_2359, targetMs, storage: mockStorage, testingMode: false });
  assert.equal(stateAt2359.trulyUnlocked, false);
  assert.equal(stateAt2359.showEnterButton, false);
  assert.equal(CORE.getCountdownParts(dec19_2359, targetMs).minutes, '01');

  const stateAt235959 = CORE.getCountdownScreenState({ nowMs: dec19_235959, targetMs, storage: mockStorage, testingMode: false });
  assert.equal(stateAt235959.trulyUnlocked, false);
  assert.equal(stateAt235959.showEnterButton, false);
  assert.equal(CORE.getCountdownParts(dec19_235959, targetMs).seconds, '01');
  // Even 200ms before midnight, countdown still shows 01 second left and does not unlock early
  const almostMidnight = CORE.getCountdownParts(targetMs - 200, targetMs);
  assert.equal(almostMidnight.isUnlocked, false);
  assert.equal(almostMidnight.seconds, '01');
  assert.equal(store.get('alwmjfy_unlocked_2026'), undefined);

  const stateAtMidnight = CORE.getCountdownScreenState({ nowMs: targetMs, targetMs, storage: mockStorage, testingMode: false });
  assert.equal(stateAtMidnight.trulyUnlocked, true);
  assert.equal(stateAtMidnight.showCountdown, false);
  assert.equal(stateAtMidnight.showEnterButton, true);
  assert.equal(store.get('alwmjfy_unlocked_2026'), 'true');
});






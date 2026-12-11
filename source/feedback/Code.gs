/**
 * Crossfire feedback and play-data receiver: a Google Apps Script web app that writes into the Google Sheet it is attached to.
 * Setup steps for a non-developer are in source/FEEDBACK.md.
 *
 * The game POSTs JSON as text/plain (so the browser sends no CORS preflight, which Apps Script does not answer):
 *   {"type":"feedback", ...}  -> one row on the "Feedback" tab
 *   {"type":"events", "events":[...]} -> one row per event on the "Events" tab
 *   {"type":"survey", "answers":{...}} -> one row on the "Survey" tab (the end-of-game questions after the final mission is won)
 * Every cell is length-capped and neutralised against spreadsheet formula injection before it is written.
 */
var MAX_BODY = 30000;        // characters; the game sends at most about 20 KB per batch
var MAX_EVENTS = 100;        // the game sends at most 50 per batch
var CELL_MAX = 5000;

var FEEDBACK_COLUMNS = ['Time (UTC)', 'Category', 'Rating', 'Note', 'Contact', 'Level', 'Scene', 'Hero', 'Loadout', 'Loadout JSON',
  'Difficulty', 'Health', 'Max health', 'Kills', 'Damage taken', 'Mission seconds', 'Session seconds', 'Points',
  'Unlocked (variants and passives)', 'Unlock-all on', 'FPS average', 'FPS lowest', 'Console errors', 'Build', 'Browser', 'Viewport',
  'Player', 'Session'];
// One column per question id in dist/feedback-core.js (SURVEY_QUESTIONS), then the game state at the win. Choices are stored as their ids
// (too-easy, just-right, too-hard, mission-1, volt, yes, mostly, smooth, some-stutter, definitely, ...).
var SURVEY_COLUMNS = ['Time (UTC)', 'Change one thing', 'Fun (1-5)', 'Difficulty', 'Favorite mission', 'Favorite hero', 'Knew what to do',
  'Performance', 'Play more', 'Best moment', 'Contact', 'Hero played', 'Difficulty setting', 'Mission seconds', 'Kills', 'Damage taken',
  'Points', 'Loadout', 'FPS average', 'FPS lowest', 'Console errors', 'Build', 'Browser', 'Viewport', 'Player', 'Session'];
var EVENT_COLUMNS = ['Time (UTC)', 'Player', 'Session', 'Event', 'Scene', 'Hero', 'Difficulty', 'Outcome', 'Seconds', 'Build', 'Data (JSON)'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_BODY) return reply_('rejected');
    var body = JSON.parse(raw);
    lock.waitLock(10000);
    locked = true;
    if (body.type === 'feedback') return reply_(addFeedback_(body));
    if (body.type === 'events') return reply_(addEvents_(body));
    if (body.type === 'survey') return reply_(addSurvey_(body));
    return reply_('ignored');
  } catch (err) {
    return reply_('error');
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (ignore) {} }
  }
}

// Opening the web app address in a browser shows this, which is a quick way to check the deployment is live.
function doGet() {
  return reply_('Crossfire feedback receiver is running.');
}

// Run this once from the editor: it asks for permission and creates the three tabs with their headings.
function setup() {
  tab_('Feedback', FEEDBACK_COLUMNS);
  tab_('Events', EVENT_COLUMNS);
  tab_('Survey', SURVEY_COLUMNS);
}

function addFeedback_(b) {
  // The game retries a note that failed to send; the same id is only recorded once.
  var id = text_(b.id, 40);
  var cache = CacheService.getScriptCache();
  if (id && cache.get('fb:' + id)) return 'duplicate';
  var unlocked = (b.unlockedVariants == null && b.unlockedPassives == null) ? '' :
    (num_(b.unlockedVariants) + ' variants, ' + num_(b.unlockedPassives) + ' passives');
  var row = [
    text_(b.time, 40), text_(b.category, 20), text_(b.rating, 10), text_(b.note, 2000), text_(b.contact, 120),
    text_(b.level, 80), text_(b.scene, 40), text_(b.heroName || b.heroId, 60), text_(b.loadoutText, 320),
    text_(b.loadout ? JSON.stringify(b.loadout) : '', 1500),
    text_(b.difficulty, 24), num_(b.hp), num_(b.maxHp), num_(b.kills), num_(b.damageTaken), num_(b.missionSeconds),
    num_(b.sessionSeconds), num_(b.points), unlocked, b.unlockAll === true ? 'yes' : b.unlockAll === false ? 'no' : '',
    num_(b.fpsAvg), num_(b.fpsMin), text_((b.errors || []).join(' | '), 1600), text_(b.build, 40),
    text_(b.userAgent, 220), text_(b.viewport, 24), text_(b.playerId, 64), text_(b.sessionId, 64)
  ];
  append_('Feedback', FEEDBACK_COLUMNS, [row]);
  if (id) cache.put('fb:' + id, '1', 21600);
  return 'ok';
}

function addSurvey_(b) {
  // Same de-duplication as feedback: a survey that failed to send is retried with the same id and recorded once.
  var id = text_(b.id, 40);
  var cache = CacheService.getScriptCache();
  if (id && cache.get('sv:' + id)) return 'duplicate';
  var a = b.answers || {};
  var row = [
    text_(b.time, 40), text_(a.change, 600), num_(a.fun), text_(a.difficulty, 24), text_(a.favoriteMission, 24), text_(a.favoriteHero, 24),
    text_(a.clarity, 24), text_(a.performance, 24), text_(a.replay, 24), text_(a.best, 600), text_(b.contact, 120),
    text_(b.heroName || b.heroId, 60), text_(b.difficulty, 24), num_(b.missionSeconds), num_(b.kills), num_(b.damageTaken),
    num_(b.points), text_(b.loadoutText, 320), num_(b.fpsAvg), num_(b.fpsMin), text_((b.errors || []).join(' | '), 1600),
    text_(b.build, 40), text_(b.userAgent, 220), text_(b.viewport, 24), text_(b.playerId, 64), text_(b.sessionId, 64)
  ];
  append_('Survey', SURVEY_COLUMNS, [row]);
  if (id) cache.put('sv:' + id, '1', 21600);
  return 'ok';
}

function addEvents_(b) {
  var events = (b.events || []).slice(0, MAX_EVENTS);
  var rows = [];
  for (var i = 0; i < events.length; i++) {
    var ev = events[i] || {}, d = ev.d || {};
    rows.push([
      text_(ev.t, 40), text_(b.playerId, 64), text_(b.sessionId, 64), text_(ev.e, 40), text_(b.scene, 40),
      text_(d.hero, 40), text_(d.difficulty, 24), text_(d.outcome, 20), num_(d.seconds), text_(b.build, 40),
      text_(JSON.stringify(d), CELL_MAX)
    ]);
  }
  if (rows.length) append_('Events', EVENT_COLUMNS, rows);
  return 'ok';
}

function tab_(name, columns) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// One setValues call per batch, so a 50-event batch is a single write.
function append_(name, columns, rows) {
  var sheet = tab_(name, columns);
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, columns.length).setValues(rows);
}

// Text for a cell: capped, and a leading = + - or @ gets an apostrophe so the Sheet never treats it as a formula.
function text_(value, max) {
  if (value === null || value === undefined) return '';
  var s = String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, Math.min(max || CELL_MAX, CELL_MAX));
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function num_(value) {
  if (value === null || value === undefined || value === '') return '';
  var n = Number(value);
  return isFinite(n) ? n : '';
}

function reply_(message) {
  return ContentService.createTextOutput(message);
}

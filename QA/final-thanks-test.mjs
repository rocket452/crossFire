// The "you won" screen after the final mission: how battle.js reaches it, which mission counts as final, and that the survey is
// sent to the Sheet script's Survey tab. Source checks like hero-down-screen-test.mjs, because the real game needs private assets.
// Browser behaviour is in QA/final-thanks-browser.cjs. Run: node QA/final-thanks-test.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MISSIONS} from '../dist/evacuation-briefing.js';
import {SURVEY_QUESTIONS} from '../dist/feedback-core.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const battle=read('dist/battle.js'),report=read('dist/mission-report.js'),handoff=read('dist/mission-handoff.js'),briefing=read('dist/evacuation-briefing.js'),gs=read('source/feedback/Code.gs'),thanks=read('dist/final-thanks.js'),guide=read('source/FEEDBACK.md');

// The final mission is the last numbered mission in the list.
const final=MISSIONS.filter(m=>m.select&&/^mission-\d+$/.test(m.scene||'')).pop();
assert.equal(final.scene,'mission-4');assert.match(final.name,/Mission 4/);
assert.match(battle,/const finalMissionScene=BRIEFING_MISSIONS\.filter\(m=>m\.select&&\/\^mission-\\d\+\$\/\.test\(m\.scene\|\|''\)\)\.pop\(\)\?\.scene/,'battle.js derives the final mission from the mission list');
assert.match(battle,/MISSIONS as BRIEFING_MISSIONS/);

// A win of the final mission remembers its report; Continue then opens the thanks screen, everything else reloads the mission list.
assert.match(battle,/onContinue:\(\)=>finalVictoryReport\?openFinalThanks\(\):returnToMissions\(\)/,'Continue opens the thanks screen only after a final-mission win');
assert.match(battle,/if\(finalMissionMode\)finalVictoryReport=report;missionReport\.show\(report,finalMissionMode\?\{continueLabel:'Continue'\}:undefined\)/,'only the final mission relabels the button');
assert.match(battle,/\.catch\(error=>\{console\.warn\('Final screen unavailable',error\);returnToMissions\(\);\}\)/,'a failed load falls back to the mission list');
assert.match(battle,/const goBack=\(\)=>returnToMissions\(\)/,'the thanks screen returns to the mission selector');
assert.match(battle,/function returnToMissions\(\)\{\s*if\(returnToMissionSelect\(\)\)return;\s*missionReport\?\.hide\(\);finalVictoryReport=null;pendingMissionReport=null;\s*if\(evacuationBriefing\)\{resetDistrict\(\);menuMusic\.start\(\);evacuationBriefing\.open\('missions'\);return;\}/,'standalone missions reopen a clean mission selector');
assert.match(handoff,/export function returnToMissionSelect\(\)\{\s*if\(!embeddedMission\(\)\)return false;\s*window\.parent\.postMessage\(\{type:RETURN\},location\.origin\);\s*return true;/,'embedded missions ask their parent to return to its menu');
assert.match(handoff,/else if\(event\.data\.type===RETURN\)\{finish\(\);frame\.remove\(\);window\.__suspendRender=false;onReturnToMissions\?\.\(\);\}/,'the parent removes the completed mission frame');
assert.match(briefing,/onReturnToMissions:\(\)=>\{this\.backgroundMission=null;this\.loadingMission=false;this\.choiceScene=null;this\.backgroundHero=null;const app=document\.querySelector\('\.app'\);if\(app\)app\.style\.visibility='';menuMusic\.start\(\);this\.open\('missions'\);\}/,'the parent restores the mission-selection screen');
assert.match(battle,/import\('\.\/final-thanks\.js\?v=[\w.-]+'\)/,'the screen is loaded only when needed');
// The defeat report supplies its own restart and quit handlers, so a loss can never reach the thanks screen.
assert.match(battle,/missionReport\.show\(deathReport,\{tips:tipsHtml\(sceneKey\(\)\),onRestart:restartMission/,'defeat keeps its own restart handler');
assert(!/finalVictoryReport=/.test(battle.slice(battle.indexOf('function heroDeathSequence'),battle.indexOf('function bankDeathPoints'))),'a defeat never sets the victory report');
// The report's totals replace the live counters, which are gone once the mission has finished.
assert.match(battle,/s\.context\.stats=\{kills:r\.kills,damageDealt:r\.damageDealt,damageTaken:r\.damageTaken\};s\.context\.missionSeconds=r\.seconds/);

// The report's button label is configurable and defaults to the old text.
assert.match(report,/continueLabel='Back to missions'/);assert.match(report,/data-continue>\$\{continueLabel\}<\/button>/);

// Screen content.
assert.match(thanks,/Congratulations, you won!/);assert.match(thanks,/Thanks for playing my game!/);
assert.match(thanks,/telemetry\.configured&&!surveyAnswered\(\)/,'the questions only appear when feedback is set up and not yet answered');
assert.match(thanks,/telemetry\.sendSurvey\(/);assert.match(thanks,/KEYS\.surveyDone/);
assert.match(read('dist/feedback.js'),/dialog\.evac-briefing:not\(\.final-thanks\) \.evac-briefing-inner/,'the thanks screen gets no extra Send feedback link');

// Sheet script: one column per question id on the Survey tab.
assert.match(gs,/body\.type === 'survey'/);assert.match(gs,/tab_\('Survey', SURVEY_COLUMNS\)/);
for(const q of SURVEY_QUESTIONS)assert(gs.includes('a.'+q.id),`Code.gs reads answers.${q.id}`);
assert.match(guide,/If you could change one thing/);assert(guide.indexOf('If you could change one thing')<guide.indexOf('How fun was it overall?'),'the guide lists it first');
console.log('PASS Final mission: thanks screen is wired to the last mission win only, falls back safely, and the survey reaches the Sheet script');

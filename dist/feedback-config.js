// Where feedback notes and anonymous play data are sent: the web app URL from source/feedback/Code.gs (setup steps in
// source/FEEDBACK.md). Public `main` keeps this EMPTY, which turns the feedback button, the play-data notice and all
// collection off. Anyone who has the URL can post rows to the Sheet, so set the real URL only in the private build branch
// (see AGENTS.md and source/PRIVATE_ASSETS.md).
export const FEEDBACK_ENDPOINT='';

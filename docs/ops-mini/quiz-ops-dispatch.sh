#!/bin/sh
# Starts the Quiz ops workflows on the Mac mini, because GitHub's own schedule
# never fired (18 Dec 2026: 0 of 4 slots, with and without `timezone:`).
# PROJ-242, Quiz/docs/decisions/tracing.md. launchd calls it:
#   com.gregrothwell.quiz-ops-site     weekdays 08:07-18:07 UK  -> site
#   com.gregrothwell.quiz-ops-summary  Mondays 08:03 UK         -> summary
# A red run emails Greg: he is the one who dispatched it, through this gh login.
set -u
case "${1:-}" in
  site) wf=ops-site.yml ;;
  summary) wf=ops-summary.yml ;;
  *) echo "usage: $0 site|summary" >&2; exit 2 ;;
esac
log="$HOME/Library/Logs/quiz-ops-dispatch.log"
if out=$(/opt/homebrew/bin/gh workflow run "$wf" --repo gregjrothwell/quiz --ref master 2>&1); then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $wf dispatched" >> "$log"
else
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $wf DISPATCH FAILED: $out" >> "$log"
  exit 1
fi

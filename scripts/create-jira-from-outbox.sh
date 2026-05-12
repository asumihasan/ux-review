#!/usr/bin/env bash
# Process UX Review findings from ~/ux-review-outbox and create Jira issues.
# Each finding is a directory: <id>/finding.json + optional *.png screenshots.
# After success the directory moves to ~/ux-review-outbox/done/<id>.
#
# Usage:
#   ./scripts/create-jira-from-outbox.sh           # process once
#   ./scripts/create-jira-from-outbox.sh --watch   # loop every 5 s
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./jira-api.sh
source "${SCRIPT_DIR}/jira-api.sh"

OUTBOX="${UX_REVIEW_OUTBOX:-${HOME}/ux-review-outbox}"
DONE_DIR="${OUTBOX}/done"
mkdir -p "${OUTBOX}" "${DONE_DIR}"

process_one() {
  local dir="$1"
  local json="${dir}/finding.json"
  if [[ ! -f "${json}" ]]; then
    return
  fi

  local id title project_key issue_type
  id="$(python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d['id'])" "${json}")"
  title="$(python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d['title'])" "${json}")"
  project_key="$(python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d.get('projectKey','CPUX'))" "${json}")"
  issue_type="$(python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d.get('issueTypeName','Story'))" "${json}")"

  if [[ -z "${title}" || "${title}" == "None" ]]; then
    echo "skip ${dir}: no title"
    return
  fi

  echo "Creating Jira for: ${title}"

  local payload_file="${dir}/_jira-payload.json"
  python3 - "${json}" "${project_key}" "${issue_type}" > "${payload_file}" <<'PYEOF'
import json, sys
f = json.load(open(sys.argv[1]))
pk = sys.argv[2]
it = sys.argv[3]

lines = []
lines.append(f"*Summary:* {f['title']}")
lines.append(f"*Type:* {f.get('type','ux_bug')}")
lines.append(f"*Severity:* {f.get('severity','major')}")
if f.get("pageLabel"):
    lines.append(f"*Page:* {f['pageLabel']}")
if f.get("stagingUrl"):
    lines.append(f"*Staging:* {f['stagingUrl']}")
if f.get("selectorHint"):
    lines.append(f"*Selector:* {f['selectorHint']}")
if f.get("expectedVsActual"):
    lines.append("")
    lines.append(f"h3. Expected vs actual")
    lines.append(f['expectedVsActual'])
if f.get("patternFlyUrl"):
    lines.append(f"*PatternFly:* {f['patternFlyUrl']}")
if f.get("patternFlyNote"):
    lines.append(f"*PatternFly note:* {f['patternFlyNote']}")

desc_text = "\n".join(lines)

adf = {
    "type": "doc",
    "version": 1,
    "content": [
        {"type": "paragraph", "content": [{"type": "text", "text": line or " "}]}
        for line in desc_text.split("\n")
    ]
}

payload = {
    "fields": {
        "project": {"key": pk},
        "summary": f["title"],
        "description": adf,
        "issuetype": {"name": it},
    }
}
print(json.dumps(payload, indent=2))
PYEOF

  local result
  result="$(jira_create_issue_file "${payload_file}")"
  local key
  key="$(echo "${result}" | python3 -c "import json,sys; print(json.load(sys.stdin).get('key',''))" 2>/dev/null || true)"

  if [[ -z "${key}" ]]; then
    echo "  FAILED — Jira response: ${result}"
    return 1
  fi
  echo "  Created ${key}"

  # Attach screenshots
  for png in "${dir}"/*.png; do
    [[ -f "${png}" ]] || continue
    echo "  Attaching $(basename "${png}") to ${key}"
    _jira_curl POST "issue/${key}/attachments" \
      -H 'X-Atlassian-Token: no-check' \
      -F "file=@${png}"
    echo
  done

  # Write key back into finding.json
  python3 -c "
import json,sys
p=sys.argv[1]; k=sys.argv[2]
d=json.load(open(p))
d['jiraKey']=k
json.dump(d,open(p,'w'),indent=2)
" "${json}" "${key}"

  # Move to done
  mv "${dir}" "${DONE_DIR}/"
  echo "  Done — moved to ${DONE_DIR}/$(basename "${dir}")"
}

process_all() {
  local found=0
  for dir in "${OUTBOX}"/*/; do
    [[ -d "${dir}" ]] || continue
    local base
    base="$(basename "${dir}")"
    [[ "${base}" == "done" ]] && continue
    process_one "${dir}" || true
    found=1
  done
  if [[ ${found} -eq 0 ]]; then
    echo "No findings in ${OUTBOX}"
  fi
}

if [[ "${1:-}" == "--watch" ]]; then
  echo "Watching ${OUTBOX} every 5 s  (Ctrl+C to stop)"
  while true; do
    process_all
    sleep 5
  done
else
  process_all
fi

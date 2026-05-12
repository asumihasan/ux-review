#!/usr/bin/env bash
# Jira Cloud REST helpers for Red Hat Atlassian.
# Usage: from repo root — source "scripts/jira-api.sh"
#        or run: ./scripts/jira-api.sh <command> [args...]
# Token: ~/.jira-token (chmod 600). Keep only on your machine; never commit.

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  set -euo pipefail
fi

JIRA_API_ROOT="${JIRA_API_ROOT:-https://redhat.atlassian.net/rest/api/3}"
# Set JIRA_EMAIL to your issues.redhat.com / Atlassian account email.
JIRA_EMAIL="${JIRA_EMAIL:-ahasan@redhat.com}"

_jira_read_token() {
  if [[ ! -f "${HOME}/.jira-token" ]]; then
    echo "jira-api: missing ${HOME}/.jira-token (chmod 600)" >&2
    return 1
  fi
  # Single-line token; trim only newline
  tr -d '\r\n' < "${HOME}/.jira-token"
}

_jira_userpass() {
  local t
  t="$(_jira_read_token)" || return 1
  printf '%s:%s' "${JIRA_EMAIL}" "${t}"
}

_jira_curl() {
  local method="$1"
  local path="$2"
  shift 2
  path="${path#/}"
  curl -sS -X "${method}" \
    -u "$(_jira_userpass)" \
    -H 'Accept: application/json' \
    "${@}" \
    "${JIRA_API_ROOT}/${path}"
}

_jira_curl_json() {
  local method="$1"
  local path="$2"
  local json="$3"
  _jira_curl "${method}" "${path}" \
    -H 'Content-Type: application/json' \
    -d "${json}"
}

jira_search() {
  local jql="$1"
  local payload
  payload="$(JQL="${jql}" python3 -c 'import json,os; print(json.dumps({"jql": os.environ["JQL"], "maxResults": 50}))')"
  _jira_curl POST 'search/jql' -H 'Content-Type: application/json' -d "${payload}"
  echo
}

jira_get_issue() {
  local key="$1"
  _jira_curl GET "issue/${key}"
  echo
}

jira_create_issue() {
  local json="$1"
  _jira_curl_json POST 'issue' "${json}"
  echo
}

# POST body from a file (avoids shell quoting / size limits for large JSON).
jira_create_issue_file() {
  local f="$1"
  if [[ ! -f "$f" ]]; then
    echo "jira-api: file not found: ${f}" >&2
    return 1
  fi
  _jira_curl_json POST 'issue' "$(cat "${f}")"
  echo
}

jira_edit_issue() {
  local key="$1"
  local json="$2"
  _jira_curl_json PUT "issue/${key}" "${json}"
  echo
}

jira_transition_issue() {
  local key="$1"
  local json="$2"
  _jira_curl_json POST "issue/${key}/transitions" "${json}"
  echo
}

jira_get_transitions() {
  local key="$1"
  _jira_curl GET "issue/${key}/transitions"
  echo
}

jira_add_comment() {
  local key="$1"
  local text="$2"
  local json
  json="$(TEXT="${text}" python3 -c 'import json,os
t=os.environ["TEXT"]
print(json.dumps({"body":{"type":"doc","version":1,"content":[{"type":"paragraph","content":[{"type":"text","text":t}]}]}}))
')"
  _jira_curl_json POST "issue/${key}/comment" "${json}"
  echo
}

jira_lookup_user() {
  local q="$1"
  _jira_curl GET "user/search?query=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "${q}")"
  echo
}

jira_link_issues() {
  local link_type="$1"
  local inward="$2"
  local outward="$3"
  local json
  json="$(python3 -c 'import json,sys; a=sys.argv[1:]; print(json.dumps({"type":{"name":a[0]},"inwardIssue":{"key":a[1]},"outwardIssue":{"key":a[2]}}))' "${link_type}" "${inward}" "${outward}")"
  _jira_curl_json POST 'issueLink' "${json}"
  echo
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  cmd="${1:-}"
  shift || true
  case "${cmd}" in
    jira_search | search)
      jira_search "$*"
      ;;
    jira_get_issue | get) jira_get_issue "${1:-}" ;;
    jira_create_issue | create) jira_create_issue "${1:-}" ;;
    jira_create_issue_file | create-file) jira_create_issue_file "${1:-}" ;;
    jira_edit_issue | edit) jira_edit_issue "${1:-}" "${2:-}" ;;
    jira_transition_issue | transition) jira_transition_issue "${1:-}" "${2:-}" ;;
    jira_get_transitions | transitions) jira_get_transitions "${1:-}" ;;
    jira_add_comment | comment)
      k="${1:-}"
      shift || true
      jira_add_comment "${k}" "$*"
      ;;
    jira_lookup_user | user) jira_lookup_user "${1:-}" ;;
    jira_link_issues | link) jira_link_issues "${1:-}" "${2:-}" "${3:-}" ;;
    *)
      echo "usage: $0 {search|get|create|create-file|edit|transition|transitions|comment|user|link} ..." >&2
      echo "Or: source scripts/jira-api.sh  then call jira_search \"...\"" >&2
      exit 1
      ;;
  esac
fi

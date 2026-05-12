# Create the UX review epic in CPUX (Jira REST API, not MCP)

Uses **`scripts/jira-api.sh`** against `https://redhat.atlassian.net/rest/api/3` (browse: `https://issues.redhat.com/browse/KEY`).

## Prerequisites

1. **API token** in `~/.jira-token` (mode `600`). Create or rotate at <https://id.atlassian.com/manage-profile/security/api-tokens>.
2. **Email** your Atlassian account: `export JIRA_EMAIL='you@redhat.com'` if it differs from the default in `jira-api.sh`.

## Regenerate the JSON payload (optional)

After editing `scripts/build_cpux_ux_review_epic.py`:

```bash
python3 scripts/build_cpux_ux_review_epic.py > scripts/jira-payloads/cpux-ux-review-epic.json
```

## Create the epic

```bash
cd /path/to/your/clone
source scripts/jira-api.sh
jira_create_issue_file scripts/jira-payloads/cpux-ux-review-epic.json
```

Or one line without sourcing:

```bash
./scripts/jira-api.sh create-file scripts/jira-payloads/cpux-ux-review-epic.json
```

A successful response includes `"key": "CPUX-####"`. Open `https://issues.redhat.com/browse/CPUX-####`.

## Child stories (design & exploration — preview before Jira)

1. **Preview in the terminal** (nothing written, no Jira API):

   ```bash
   python3 scripts/build_cpux_ux_review_stories.py
   # or: python3 scripts/build_cpux_ux_review_stories.py preview
   ```

2. Edit **`scripts/build_cpux_ux_review_stories.py`** if you want different titles or scope.

3. **Write JSON** when ready:

   ```bash
   python3 scripts/build_cpux_ux_review_stories.py write CPUX-####
   ```

4. **Create in Jira** only after you approve the JSON:

   ```bash
   for f in scripts/jira-payloads/cpux-ux-review-story-*.json; do
     ./scripts/jira-api.sh create-file "$f"
   done
   ```

Each story sets **Epic link** `customfield_10014`, **HCC** component, **Activity type**, and **story points** (`customfield_10028`).

## Raw `curl` (no helper)

```bash
curl -sS -X POST \
  -u "${JIRA_EMAIL}:$(tr -d '\r\n' < ~/.jira-token)" \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  --data-binary @scripts/jira-payloads/cpux-ux-review-epic.json \
  'https://redhat.atlassian.net/rest/api/3/issue'
```

## Fields in the payload

| Item | Value |
|------|--------|
| Project | `CPUX` |
| Type | `Epic` |
| Component | HCC (`68524`) |
| Activity type | Make (`customfield_10464` = `10319`) |
| Label | `problem-statement-assumption` |

If Jira returns `400`, check **Size** and required fields via createmeta (see [`.cursor/rules/jira-direct-api.mdc`](../.cursor/rules/jira-direct-api.mdc)).

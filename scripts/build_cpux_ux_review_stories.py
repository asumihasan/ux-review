#!/usr/bin/env python3
"""
CPUX / HCC child stories: design & exploration only (no implementation commitments).

  python3 scripts/build_cpux_ux_review_stories.py preview
  python3 scripts/build_cpux_ux_review_stories.py write CPUX-####
      Writes scripts/jira-payloads/cpux-ux-review-story-NN.json (create in Jira only when you approve).
"""
from __future__ import annotations

import json
import sys
from typing import Any

ORIENT = "10317"
EXPLORE = "10318"


def text_p(text: str) -> dict[str, Any]:
    return {
        "type": "paragraph",
        "content": [{"type": "text", "text": text}],
    }


def h3(t: str) -> dict[str, Any]:
    return {
        "type": "heading",
        "attrs": {"level": 3},
        "content": [{"type": "text", "text": t}],
    }


def adf_design_story(
    intro: str, exploration: str, deliverables: list[str], out_of_scope: str
) -> dict[str, Any]:
    content: list[dict[str, Any]] = [
        h3("Intent"),
        text_p(intro),
        h3("Exploration focus"),
        text_p(exploration),
        h3("Expected deliverables (design artifacts)"),
    ]
    for d in deliverables:
        content.append(
            {
                "type": "paragraph",
                "content": [{"type": "text", "text": f"\u2022 {d}"}],
            }
        )
    content.append(h3("Out of scope for this story"))
    content.append(text_p(out_of_scope))
    return {"type": "doc", "version": 1, "content": content}


STORIES: list[dict[str, Any]] = [
    {
        "n": 1,
        "summary": "[HCC] Orient: problem frame, success signals, and non-goals (UX review)",
        "activity_id": ORIENT,
        "points": 3,
        "description": adf_design_story(
            "Align on why this UX review experience should exist for HCC, what “good” looks like for reviewers in preprod, and what we will not try to solve in the first design pass.",
            "Short working session or async brief: audience, top jobs-to-be-done, constraints (local-first, internal policy), and open questions.",
            [
                "1–2 page brief or workshop notes (problems, goals, non-goals, open questions).",
                "List of success signals (e.g. time-to-file, clarity of feedback) for later validation — not a build commitment.",
            ],
            "No production code, no Jira bulk creation, no external AI integration decisions.",
        ),
    },
    {
        "n": 2,
        "summary": "[HCC] Explore: end-to-end review journey and opportunity map",
        "activity_id": EXPLORE,
        "points": 5,
        "description": adf_design_story(
            "Understand how a reviewer gets from preprod to a filed, shareable finding today — and where the experience can reduce friction or clarify tradeoffs.",
            "Journey map or flow options (compare, session, finding, export). Note emotional beats and handoffs to eng/design.",
            [
                "Journey map or equivalent (Figma, Mural, or doc) with 1–2 alternative flows where helpful.",
                "Opportunity list: where design can help most (annotated, prioritized for later design sprints).",
            ],
            "No pixel-perfect UI build; no API integration work.",
        ),
    },
    {
        "n": 3,
        "summary": "[HCC] Explore: Compare & visual review — interaction and feedback concepts",
        "activity_id": EXPLORE,
        "points": 5,
        "description": adf_design_story(
            "Explore how reviewers judge staging vs design reference without relying on a single static diff image as the only signal.",
            "Concepts for comparison UX (e.g. layout, onion-skin, diff emphasis, supporting numbers) and how they support written findings.",
            [
                "Set of 2–3 design concepts (Figma or annotated screenshots) with short pros/cons per concept.",
                "Clear statement of what each concept assumes (e.g. file-based compare vs future DOM assist).",
            ],
            "Implementation in the React app, pixelmatch tuning, or performance work.",
        ),
    },
    {
        "n": 4,
        "summary": "[HCC] Explore: findings & sessions — form model, density, and trust",
        "activity_id": EXPLORE,
        "points": 5,
        "description": adf_design_story(
            "Design how findings and sessions are structured and presented so reviewers are not overwhelmed, and trust in “local only” is understandable.",
            "Field grouping, required vs optional, references to Figma/PatternFly, empty states, and how export fits the mental model.",
            [
                "Wireframes or low-fi patterns for list + create + edit (key screens only).",
                "Copy direction for data handling (local storage, export) at a UX level; pair with any compliance note as a follow-up, not legalese in this story.",
            ],
            "Engineering of Dexie schema, full PatternFly refactors, or security sign-off text beyond UX direction.",
        ),
    },
]


def build_story(epic_key: str, s: dict[str, Any]) -> dict[str, Any]:
    return {
        "fields": {
            "project": {"key": "CPUX"},
            "issuetype": {"name": "Story"},
            "summary": s["summary"],
            "description": s["description"],
            "components": [{"id": "68524"}],
            "customfield_10014": epic_key,
            "customfield_10464": {"id": s["activity_id"]},
            "customfield_10028": s["points"],
        }
    }


def run_preview() -> None:
    print("UX Review — design & exploration stories (preview only; nothing created in Jira)\n")
    print("=" * 72)
    for s in STORIES:
        print(f"\n### Story {s['n']}: {s['summary']}")
        act = "Orient" if s["activity_id"] == ORIENT else "Explore"
        print(f"    Activity: {act}  |  Story points: {s['points']}")
        desc = s["description"]
        for block in desc.get("content", []):
            t = block.get("type")
            if t == "heading":
                txt = "".join(c.get("text", "") for c in block.get("content", []))
                print(f"\n  **{txt}**")
            elif t == "paragraph":
                line = "".join(c.get("text", "") for c in block.get("content", []))
                print(f"  {line}")
    print("\n" + "=" * 72)
    print("\nNext: edit scripts/build_cpux_ux_review_stories.py if you want changes.")
    print("When satisfied, run:  python3 scripts/build_cpux_ux_review_stories.py write CPUX-####")
    print("Then review JSON, then:  ./scripts/jira-api.sh create-file <path-to-json>\n")


def run_write(epic_key: str) -> None:
    epic_key = epic_key.strip().upper()
    outdir = "scripts/jira-payloads"
    for s in STORIES:
        path = f"{outdir}/cpux-ux-review-story-{s['n']:02d}.json"
        with open(path, "w", encoding="utf-8") as f:
            json.dump(build_story(epic_key, s), f, indent=2)
            f.write("\n")
        print(path)
    print(f"Epic link: {epic_key}", file=sys.stdout)


def main() -> None:
    args = sys.argv[1:]
    if args and args[0] in ("-h", "--help", "help"):
        print(__doc__ or "usage: build_cpux_ux_review_stories.py [preview] | write <EPIC_KEY>")
        sys.exit(0)

    if not args:
        run_preview()
        return

    cmd = args[0].lower()
    if cmd == "preview":
        run_preview()
        return
    if cmd == "write":
        if len(args) < 2:
            print("usage: build_cpux_ux_review_stories.py write <EPIC_KEY>", file=sys.stderr)
            sys.exit(1)
        run_write(args[1])
        return

    print("usage: build_cpux_ux_review_stories.py preview | write <EPIC_KEY>", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()

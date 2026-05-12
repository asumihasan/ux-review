#!/usr/bin/env python3
"""
Emit JSON for POST /rest/api/3/issue — CPUX Epic, HCC (local-first browser UX review app).
Run: python3 scripts/build_cpux_ux_review_epic.py > scripts/jira-payloads/cpux-ux-review-epic.json
"""
from __future__ import annotations

import json
import sys


def text_p(text: str) -> dict:
    return {
        "type": "paragraph",
        "content": [{"type": "text", "text": text}],
    }


def h3(title: str) -> dict:
    return {
        "type": "heading",
        "attrs": {"level": 3},
        "content": [{"type": "text", "text": title}],
    }


def bullet_list(items: list[str]) -> dict:
    return {
        "type": "bulletList",
        "content": [
            {
                "type": "listItem",
                "content": [text_p(item)],
            }
            for item in items
        ],
    }


def build_description_adf() -> dict:
    return {
        "type": "doc",
        "version": 1,
        "content": [
            h3("What"),
            text_p(
                "Deliver and iterate on a local-first browser app for UX/UI review "
                "of staging against Figma and PatternFly — structured findings, sessions, Compare (image-based diff), "
                "exports (Jira, Markdown, print), JSON backup, and a bookmarklet. Work prioritizes less manual form entry, "
                "clearer feedback than a raw diff image, and alignment with internal / preprod data-handling expectations "
                "(no mandatory cloud processing for core paths)."
            ),
            h3("Problem Statement"),
            text_p(
                "We assume that UX designers and reviewers working against preprod spend too much time filling long forms "
                "and interpreting only a pixel overlay, which slows file-ready feedback to engineering and design-system "
                "alignment (including PatternFly). This assumption is based on internal workflow observation and the need for "
                "a repeatable, browser-local review workflow until broader research is run."
            ),
            h3("Definition of Done"),
            text_p("This Epic should be Closed once the following criteria are met:"),
            bullet_list(
                [
                    "The primary deliverable or artifact is attached or linked to this epic.",
                    "The primary deliverable of this epic has been reviewed by stakeholders.",
                    "All child tasks or stories within this epic have been closed or transferred to a follow-up epic. If a follow-up epic is created, a link to it has been added to this epic.",
                    "If follow-up development work is needed, a link to it has been added to this epic.",
                    "The experience is demonstrable: findings + sessions + Compare + export/backup; security/privacy notes for preprod and local storage are documented for the team (README or Confluence as appropriate).",
                    "Automation / feedback improvements scoped in this epic are implemented or explicitly deferred with linked follow-up work.",
                ]
            ),
        ],
    }


def main() -> None:
    body = {
        "fields": {
            "project": {"key": "CPUX"},
            "issuetype": {"name": "Epic"},
            "summary": "[UXD EPIC] Local-first UX review (Figma, PatternFly, preprod)",
            "description": build_description_adf(),
            "components": [{"id": "68524"}],
            "labels": ["problem-statement-assumption"],
            "customfield_10464": {"id": "10319"},
        }
    }
    json.dump(body, sys.stdout, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()

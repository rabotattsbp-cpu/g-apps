# G Agents — visual identity v1.0

Approved palette from the supplied reference (9 December 2026).
Use fixed identifiers and colors consistently in Control Center, task cards, future event logs, progress indicators and agent reports.

| Component | Identifier | Accent | Icon |
|---|---|---|---|
| G Director | director | #A78BFA | brain |
| G Developer | developer | #60A5FA | code |
| G Inspector | inspector | #34D399 | shield |
| G Orchestrator | orchestrator | #FBBF24 | network |
| G Journal | journal | #2DD4BF | database |

Director, Developer and Inspector are roles. Orchestrator and Journal are infrastructure modules, not independent LLM agents.
Identity color conveys ownership only, never actual execution status or success. Preserve separate semantic status labels and indicators. Do not assign agent ownership to unattributed GitHub CI runs. Preserve text labels and icons; never rely solely on color. Do not modify the G Luxury report-button palette or other G applications.
The current implementation uses fixed CSS tokens in agents/index.html; the browser regression checks all five values. Future components should use this identity table rather than inventing colors.

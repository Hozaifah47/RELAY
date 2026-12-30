# RELAY engineering decisions

## 30 December 2026

1. RELAY owns identity, permissions, conversation and mission history. A reasoning provider selects conversational models. A separate execution backend offers eligible models to the existing task scheduler. A T3 preference cannot override explicit selection or enable account access.
2. Reuse the running T3 service via its CLI and local OAuth MCP. Reject remote URLs even if T3 Connect is already on. Keep tokens in the utility process. A new scratch folder does not isolate provider tools. Require an enforceable text-only boundary before routing a reviewed RELAY prompt. Keep direct adapters usable independently.
3. Keep the existing terminal design. Energy 1, rhythm 2, motion 1. Thin separators group evidence below the editable request. Use the existing serif headings and monospaced controls for keyboard continuity. Use the clay accent for the next review action.
4. Reuse the existing ObjectGraph syntax and mission records for local refinement. No provider call, memory disclosure or grant follows from editing a prompt. Revalidate the final packet and destination at dispatch.

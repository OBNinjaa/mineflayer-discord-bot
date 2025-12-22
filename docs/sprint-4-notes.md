# Sprint 4 — Discord UX Notes

## Goals
- Improve operator clarity entirely on the Discord side (embeds, formatting, responses).
- Surface reconnect/backoff state, AFK behavior, and recent events in a glanceable format.
- Provide a log tail command for quick debugging without SSH access.
- Humanize error messaging so admins know what happened and what the system will try next.

## Non-Goals
- No changes to BotManager, StateStore, or reconnect policies. All orchestration stays untouched.
- No additional gameplay logic or automation beyond AFK behavior.

## UX Guidelines
- Status embeds include desired vs runtime state, server info, AFK mode, reconnect metadata, and last messages/errors.
- Color semantics:
  - Green: online/afk
  - Yellow: connecting/reconnecting
  - Orange: cooldown
  - Red: error
  - Gray: stopped/dry-run
- Every Discord command response is admin-gated and ephemeral by default.
- Dry-run mode must clearly prefix responses with `[DRY_RUN]`.

## Log Tail Command
- `/bot logs id:<bot> [lines]` pulls recent entries from `data/runtime/events.log`.
- Default 20 lines, max 50; sanitized/truncated per line to avoid leaking secrets.
- If logs are unavailable (file missing, dry-run without persistence) return a friendly placeholder.

## Error Messaging
- `normalizeError` categorizes common failure types (auth, network, kicked, server offline).
- `discord/errorMessages.js` maps codes to human-readable explanations and next actions for embeds.

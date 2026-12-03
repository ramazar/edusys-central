<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Rules
- Use the shared `markAverage` / `markAveragesBy` helpers for averages and rankings so every screen and export follows the same calculation without changing stored marks.
- Report exports use the shared inclusive date-range reader with stable paginated queries so marks, notes, attendance, charts, and rankings include every record in the selected period.
- Financial Excel exports fetch every page of each source table scoped to the selected school, and keep currencies separate in formula-backed summaries to avoid truncated or mixed totals.
- Validate mark scores with `markScoreError` in `src/lib/mark-validation.ts` in every mark form, backed by the `daily_marks_score_within_max` check constraint — so no entry path can save a score outside 0..top mark.

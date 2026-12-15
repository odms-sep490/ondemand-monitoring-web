# MiMi contextual intent pilot

The browser uses labeled examples as local prototypes. Only confident matches can request
map review or clarification. The classifier cannot write form values or navigate.
Existing form validation, commands and fallback remain responsible for those actions.

Training examples live in `src/features/customer/lib/createOrder/mimiIntentExamples.json`.
`heldout.json` contains different examples, including reported failure patterns.
Run `node ai-training/mimi-intent/evaluate.mjs` from the frontend root to evaluate the local baseline.
All examples are synthetic or anonymized transcripts. Add examples with the actual
step, active field and intended handling. Keep recordings and personal details out of Git.

To train an experimental SetFit model in a separate Python environment:

```powershell
python -m pip install setfit
python ai-training/mimi-intent/train_setfit.py --output "$env:TEMP/mimi-setfit"
```

The candidate is saved locally and is not loaded by the browser. The pilot data is
small; expand it with independently collected transcripts before using the heldout
result to decide whether to ship SetFit. Compare false clarifications on valid inputs
as well as accuracy on navigation, partial phone numbers and map review.

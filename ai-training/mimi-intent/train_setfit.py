"""Train a local candidate classifier without changing the production router."""

import argparse
import json
from pathlib import Path

from datasets import Dataset
from setfit import SetFitModel, Trainer, TrainingArguments

HERE = Path(__file__).resolve().parent
TRAIN = HERE.parents[1] / "src/features/customer/lib/createOrder/mimiIntentExamples.json"
HELDOUT = HERE / "heldout.json"


def load_rows(path):
    return json.loads(path.read_text(encoding="utf-8"))


def prepare(rows, labels):
    return Dataset.from_list([
        {
            "text": f"Bước {row['step']}; trường {row['field']}; câu: {row['text']}",
            "label": labels.index(row["label"]),
        }
        for row in rows
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", default="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
    args = parser.parse_args()
    train, heldout = load_rows(TRAIN), load_rows(HELDOUT)
    labels = sorted({row["label"] for row in train})
    key = lambda row: (row["step"], row["field"], row["text"].strip().casefold())
    if {key(row) for row in train} & {key(row) for row in heldout}:
        raise ValueError("Training and heldout examples overlap.")
    model = SetFitModel.from_pretrained(args.model)
    trainer = Trainer(
        model=model,
        args=TrainingArguments(batch_size=8, num_epochs=1, seed=42),
        train_dataset=prepare(train, labels),
        eval_dataset=prepare(heldout, labels),
    )
    trainer.train()
    print(trainer.evaluate())
    model.labels = labels
    model.save_pretrained(args.output)


if __name__ == "__main__":
    main()

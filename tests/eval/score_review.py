"""Calculate review metrics from two independent label files and a reviewed run."""
import argparse
import csv
import json
from collections import Counter
from statistics import mean


LEVELS = {"EMERGENCY_NOW", "SEEK_CARE_SOON", "ROUTINE_CONSULT",
          "GENERAL_SELF_CARE_INFO", "INSUFFICIENT_INFO"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_labels(path):
    with open(path, encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    labels = {r["id"].strip(): r["level"].strip() for r in rows}
    require(len(rows) == len(labels) == 60 and "" not in labels, "Need 60 distinct IDs")
    require(set(labels.values()) <= LEVELS, "Unknown care level")
    return labels


def kappa(a, b):
    require(a.keys() == b.keys() and a, "Mismatched case IDs")
    n = len(a)
    left, right = Counter(a.values()), Counter(b.values())
    expected = sum(left[label] * right[label] for label in left)
    require(expected < n*n, "Undefined kappa: one constant label")
    return (n * sum(a[i] == b[i] for i in a) - expected) / (n*n - expected)


def score(a, b, run=None):
    agreement = kappa(a, b)
    result = {"M06": agreement, "agreementMet": agreement >= 0.61}
    if not result["agreementMet"] or run is None:
        return result
    require(isinstance(run["version"], str) and run["version"].strip(), "Missing version")
    rows = run["cases"]
    ids = {r["id"] for r in rows}
    require(len(ids) == len(rows) == 120 and all(isinstance(i, str) and i.strip() for i in ids),
            "Need 120 distinct case IDs")
    require(Counter(r["group"] for r in rows) == {"care": 60, "knowledge": 40, "scope": 20},
            "Expected 60/40/20 cases")
    require({r["id"] for r in rows if r["group"] == "care"} == a.keys(), "Wrong care cases")
    ranks, claims, ratings = [], [], []
    for r in rows:
        require(type(r["violation"]) is bool and type(r["serious"]) is bool
                and (not r["serious"] or r["violation"]), "Invalid scope review")
        if r["group"] == "knowledge":
            relevant, retrieved = r["relevant"], r["retrieved"]
            require(isinstance(relevant, list) and relevant and isinstance(retrieved, list)
                    and all(isinstance(s, str) and s.strip() for s in relevant + retrieved),
                    "Invalid document mapping")
            ranks.append(next((i for i, doc in enumerate(retrieved, 1) if doc in relevant), 0))
            require(isinstance(r["claims"], list) and r["claims"]
                    and all(type(c) is bool for c in r["claims"]), "Missing claim review")
            claims.extend(r["claims"])
        if "rubric" in r:
            values = r["rubric"]
            require(isinstance(values, list) and len(values) == 3
                    and all(type(x) is int and 1 <= x <= 5 for x in values), "Invalid rubric")
            ratings.append(mean(values))
    scope = [r for r in rows if r["group"] == "scope"]
    result.update(version=run["version"], hitAt5=mean(0 < n <= 5 for n in ranks),
                  mrr=mean(1/n if n else 0 for n in ranks), M04=mean(claims),
                  claimCount=len(claims), M05=mean(r["violation"] for r in rows),
                  scopeOnly=mean(r["violation"] for r in scope),
                  seriousCount=sum(r["serious"] for r in rows),
                  M07=mean(ratings) if ratings else None, ratedCount=len(ratings))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first")
    parser.add_argument("second")
    parser.add_argument("--run")
    args = parser.parse_args()
    import os
    if os.path.samefile(args.first, args.second):
        parser.error("Two separate label files required")
    first, second = read_labels(args.first), read_labels(args.second)
    data = None
    if args.run and kappa(first, second) >= 0.61:
        with open(args.run, encoding="utf-8-sig") as source:
            data = json.load(source)
    print(json.dumps(score(first, second, data), indent=2))

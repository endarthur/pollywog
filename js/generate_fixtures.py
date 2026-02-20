"""Generate test .lfcalc fixture files for cross-language roundtrip testing."""

import sys
from pathlib import Path

# Add parent dir so we can import pollywog
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pollywog.core import CalcSet, Category, Filter, If, Number, Variable  # noqa: E402
from pollywog.helpers import (  # noqa: E402
    Average,
    CategoryFromThresholds,
    Normalize,
    Product,
    Scale,
    Sum,
    WeightedAverage,
    WeightedSum,
)

FIXTURES_DIR = Path(__file__).parent / "fixtures"
FIXTURES_DIR.mkdir(exist_ok=True)


def simple_calcset():
    """Simple calculation set with basic types."""
    cs = CalcSet(
        [
            Variable("Au", expression=[""]),
            Variable("Ag", expression=[""]),
            Number("Au_adjusted", "[Au] * 0.95"),
            Number("Ag_adjusted", "[Ag] * 0.85"),
            Number("total", "[Au_adjusted] + [Ag_adjusted]"),
            Filter("is_ore", "[total] > 0.5"),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "simple.lfcalc")
    return cs


def if_calcset():
    """Calculation set with If/IfRow conditional logic."""
    cs = CalcSet(
        [
            Variable("Au", expression=[""]),
            Number(
                "Au_capped",
                [
                    If(
                        "[Au] > 10",
                        "10",
                        "[Au]",
                    )
                ],
            ),
            Category(
                "grade_class",
                [
                    If(
                        [
                            ("[Au] > 5", "High"),
                            ("[Au] > 1", "Medium"),
                        ],
                        "Low",
                    )
                ],
            ),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "if_logic.lfcalc")
    return cs


def nested_if_calcset():
    """Calculation set with nested If blocks."""
    inner_if = If("[Au] > 2", "Premium", "Standard")
    cs = CalcSet(
        [
            Variable("Au", expression=[""]),
            Variable("zone", expression=[""]),
            Category(
                "classification",
                [
                    If(
                        [
                            ("[zone] == 1", [inner_if]),
                        ],
                        "Unclassified",
                    )
                ],
            ),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "nested_if.lfcalc")
    return cs


def helpers_calcset():
    """Calculation set built with helper functions."""
    cs = CalcSet(
        [
            Variable("Au", expression=[""]),
            Variable("Ag", expression=[""]),
            Variable("Cu", expression=[""]),
            Variable("tonnage", expression=[""]),
            Sum(["Au", "Ag", "Cu"], name="total_metals"),
            Product(["Au", "tonnage"], name="Au_content"),
            Average(["Au", "Ag"], name="avg_precious"),
            WeightedSum(["Au", "Ag"], [0.7, 0.3], name="ws_precious"),
            WeightedAverage(["Au", "Ag"], [0.7, 0.3], name="wa_precious"),
            Normalize("Au", 0, 10, name="Au_norm"),
            Scale("Au", 0.001, name="Au_pct"),
            CategoryFromThresholds(
                "Au",
                [0.5, 1.0, 2.0],
                ["Waste", "Low", "Medium", "High"],
                name="ore_class",
            ),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "helpers.lfcalc")
    return cs


def comments_calcset():
    """Calculation set with comments on items and equations."""
    cs = CalcSet(
        [
            Variable("Au", expression=[""], comment_item="Gold grade from drillholes"),
            Number(
                "Au_diluted",
                "[Au] * 0.9",
                comment_item="Diluted gold grade",
                comment_equation="Apply 10% dilution factor",
            ),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "comments.lfcalc")
    return cs


def empty_calcset():
    """Empty calculation set."""
    cs = CalcSet([])
    cs.to_lfcalc(FIXTURES_DIR / "empty.lfcalc")
    return cs


def multi_expression_calcset():
    """Calculation set with items having multiple expressions."""
    cs = CalcSet(
        [
            Variable("Au", expression=[""]),
            Variable("Ag", expression=[""]),
            Number("complex", ["[Au] * 2", If("[Ag] > 1", "[Ag]", "0")]),
        ]
    )
    cs.to_lfcalc(FIXTURES_DIR / "multi_expression.lfcalc")
    return cs


if __name__ == "__main__":
    print("Generating fixture files...")
    simple_calcset()
    print("  simple.lfcalc")
    if_calcset()
    print("  if_logic.lfcalc")
    nested_if_calcset()
    print("  nested_if.lfcalc")
    helpers_calcset()
    print("  helpers.lfcalc")
    comments_calcset()
    print("  comments.lfcalc")
    empty_calcset()
    print("  empty.lfcalc")
    multi_expression_calcset()
    print("  multi_expression.lfcalc")
    print(f"Done! Fixtures written to {FIXTURES_DIR}")

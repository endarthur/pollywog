// test_pollywog.js — Tests for pollywog.js using node:test
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const P = require("./pollywog.js");

const FIXTURES_DIR = path.join(__dirname, "fixtures");

// ─── Utility tests ──────────────────────────────────────────────────────────

describe("Utilities", function () {
  it("ensureList wraps non-arrays", function () {
    assert.deepStrictEqual(P.ensureList(5), [5]);
    assert.deepStrictEqual(P.ensureList("a"), ["a"]);
    assert.deepStrictEqual(P.ensureList([1, 2]), [1, 2]);
  });

  it("ensureStrList pads with empty strings", function () {
    var obj = { type: "if" };
    assert.deepStrictEqual(P.ensureStrList([obj, "x"]), ["", obj, "x"]);
    assert.deepStrictEqual(P.ensureStrList([5, 10]), ["", 5, 10, ""]);
    assert.deepStrictEqual(P.ensureStrList(["a", "b"]), ["a", "b"]);
  });

  it("isNumber identifies numeric values", function () {
    assert.strictEqual(P.isNumber(5), true);
    assert.strictEqual(P.isNumber("3.14"), true);
    assert.strictEqual(P.isNumber("1e5"), true);
    assert.strictEqual(P.isNumber("hello"), false);
    assert.strictEqual(P.isNumber(""), false);
    assert.strictEqual(P.isNumber(null), false);
    assert.strictEqual(P.isNumber(true), false);
  });

  it("hasFunctionCall detects function calls", function () {
    assert.strictEqual(P.hasFunctionCall("max([Au], [Ag])"), true);
    assert.strictEqual(P.hasFunctionCall("[Au] + [Ag]"), false);
    assert.strictEqual(P.hasFunctionCall("clamp([x], 0)"), true);
  });

  it("ensureBrackets wraps variable names", function () {
    assert.strictEqual(P.ensureBrackets("Au"), "[Au]");
    assert.strictEqual(P.ensureBrackets("[Au]"), "[Au]");
    assert.strictEqual(P.ensureBrackets("  grade  "), "[grade]");
    assert.strictEqual(
      P.ensureBrackets("max([Au])", true),
      "max([Au])"
    );
  });

  it("ensureVariables formats mixed values", function () {
    assert.deepStrictEqual(P.ensureVariables(["Au", 0.5, "Ag"]), [
      "[Au]",
      "0.5",
      "[Ag]",
    ]);
    assert.deepStrictEqual(P.ensureVariables("grade"), ["[grade]"]);
  });
});

// ─── IfRow tests ────────────────────────────────────────────────────────────

describe("IfRow", function () {
  it("constructs and serializes", function () {
    var row = new P.IfRow(["[Au] > 1"], ["High"]);
    assert.deepStrictEqual(row.condition, ["[Au] > 1"]);
    assert.deepStrictEqual(row.value, ["High"]);
    var d = row.toDict();
    assert.strictEqual(d.type, "if_row");
    assert.deepStrictEqual(d.test.children, ["[Au] > 1"]);
    assert.deepStrictEqual(d.result.children, ["High"]);
  });

  it("roundtrips through toDict/fromDict", function () {
    var row = new P.IfRow(["[Au] > 1"], ["High"]);
    var d = row.toDict();
    var row2 = P.IfRow.fromDict(d);
    assert.deepStrictEqual(row2.condition, ["[Au] > 1"]);
    assert.deepStrictEqual(row2.value, ["High"]);
  });

  it("copies deeply", function () {
    var row = new P.IfRow(["[Au] > 1"], ["High"]);
    var row2 = row.copy();
    row2.condition[0] = "changed";
    assert.strictEqual(row.condition[0], "[Au] > 1");
  });
});

// ─── If tests ───────────────────────────────────────────────────────────────

describe("If", function () {
  it("constructs with 2-arg mode (rows, otherwise)", function () {
    var ifBlock = new P.If(
      [new P.IfRow(["[Au] > 5"], ["High"]), new P.IfRow(["[Au] > 1"], ["Med"])],
      ["Low"]
    );
    assert.strictEqual(ifBlock.rows.length, 2);
    assert.deepStrictEqual(ifBlock.otherwise, ["Low"]);
  });

  it("constructs with 3-arg mode (condition, then, otherwise)", function () {
    var ifBlock = new P.If("[Au] > 10", "10", "[Au]");
    assert.strictEqual(ifBlock.rows.length, 1);
    assert.deepStrictEqual(ifBlock.rows[0].condition, "[Au] > 10");
    assert.deepStrictEqual(ifBlock.rows[0].value, "10");
    assert.strictEqual(ifBlock.otherwise, "[Au]");
  });

  it("constructs with tuple-like rows", function () {
    var ifBlock = new P.If(
      [
        [["[Au] > 5"], ["High"]],
        [["[Au] > 1"], ["Med"]],
      ],
      ["Low"]
    );
    assert.strictEqual(ifBlock.rows.length, 2);
    assert.strictEqual(ifBlock.rows[0] instanceof P.IfRow, true);
  });

  it("roundtrips through toDict/fromDict", function () {
    var ifBlock = new P.If(
      [new P.IfRow(["[Au] > 5"], ["High"])],
      ["Low"]
    );
    var d = ifBlock.toDict();
    assert.strictEqual(d.type, "if");
    var ifBlock2 = P.If.fromDict(d);
    assert.strictEqual(ifBlock2.rows.length, 1);
    assert.deepStrictEqual(ifBlock2.rows[0].condition, ["[Au] > 5"]);
  });
});

// ─── Item subclass tests ────────────────────────────────────────────────────

describe("NumberCalc", function () {
  it("constructs and serializes", function () {
    var n = new P.Number("Au_adj", "[Au] * 0.95");
    assert.strictEqual(n.name, "Au_adj");
    assert.deepStrictEqual(n.expression, ["[Au] * 0.95"]);
    assert.strictEqual(n.itemType, "calculation");
    assert.strictEqual(n.calculationType, "number");
    var d = n.toDict();
    assert.strictEqual(d.type, "calculation");
    assert.strictEqual(d.calculation_type, "number");
    assert.strictEqual(d.name, "Au_adj");
  });

  it("roundtrips through toDict/fromDict", function () {
    var n = new P.Number("test", ["[x] + 1"]);
    var d = n.toDict();
    var n2 = P.Number.fromDict(d);
    assert.strictEqual(n2.name, "test");
    assert.deepStrictEqual(
      n2.expression.filter(function (e) { return e !== ""; }),
      ["[x] + 1"]
    );
  });

  it("extracts dependencies", function () {
    var n = new P.Number("result", "[Au] * [Ag] + [Cu]");
    var deps = n.dependencies;
    assert.strictEqual(deps.has("Au"), true);
    assert.strictEqual(deps.has("Ag"), true);
    assert.strictEqual(deps.has("Cu"), true);
    assert.strictEqual(deps.size, 3);
  });

  it("copies deeply", function () {
    var n = new P.Number("a", ["[x] + 1"]);
    var n2 = n.copy();
    n2.name = "b";
    assert.strictEqual(n.name, "a");
  });

  it("replaces attributes", function () {
    var n = new P.Number("a", ["[x]"]);
    var n2 = n.replace({ name: "b" });
    assert.strictEqual(n2.name, "b");
    assert.strictEqual(n.name, "a");
  });
});

describe("Category", function () {
  it("constructs with string calculation_type", function () {
    var c = new P.Category("grade_class", [new P.If("[Au] > 1", "High", "Low")]);
    assert.strictEqual(c.calculationType, "string");
    var d = c.toDict();
    assert.strictEqual(d.calculation_type, "string");
  });

  it("roundtrips through toDict/fromDict", function () {
    var c = new P.Category("cls", [new P.If("[x] > 0", "Pos", "Neg")]);
    var d = c.toDict();
    var c2 = P.Category.fromDict(d);
    assert.strictEqual(c2.name, "cls");
    // Should contain If expression
    var hasIf = c2.expression.some(function (e) { return e instanceof P.If; });
    assert.strictEqual(hasIf, true);
  });
});

describe("Variable", function () {
  it("constructs with variable item_type", function () {
    var v = new P.Variable("Au", [""]);
    assert.strictEqual(v.itemType, "variable");
    var d = v.toDict();
    assert.strictEqual(d.type, "variable");
    assert.strictEqual(d.calculation_type, undefined);
  });
});

describe("Filter", function () {
  it("constructs with filter item_type", function () {
    var f = new P.Filter("is_ore", "[Au] > 0.5");
    assert.strictEqual(f.itemType, "filter");
    var d = f.toDict();
    assert.strictEqual(d.type, "filter");
  });
});

// ─── getDependencies tests ──────────────────────────────────────────────────

describe("getDependencies", function () {
  it("extracts from simple expression", function () {
    var n = new P.Number("test", "[Au] * [Ag]");
    var deps = P.getDependencies(n);
    assert.strictEqual(deps.has("Au"), true);
    assert.strictEqual(deps.has("Ag"), true);
  });

  it("extracts from If blocks", function () {
    var ifBlock = new P.If("[x] > 1", "[y]", "[z]");
    var deps = P.getDependencies(ifBlock);
    assert.strictEqual(deps.has("x"), true);
    assert.strictEqual(deps.has("y"), true);
    assert.strictEqual(deps.has("z"), true);
  });

  it("extracts from nested structures", function () {
    var n = new P.Number("result", [
      new P.If(
        [new P.IfRow(["[a] > 0"], ["[b]"])],
        ["[c]"]
      ),
    ]);
    var deps = P.getDependencies(n);
    assert.strictEqual(deps.has("a"), true);
    assert.strictEqual(deps.has("b"), true);
    assert.strictEqual(deps.has("c"), true);
  });
});

// ─── rename tests ───────────────────────────────────────────────────────────

describe("rename", function () {
  it("renames variables in expressions with dict mapper", function () {
    var n = new P.Number("test", ["[Au] * [Ag]"]);
    var renamed = P.rename(n, { Au: "Gold", Ag: "Silver" });
    assert.deepStrictEqual(renamed.expression, ["[Gold] * [Silver]"]);
  });

  it("renames variables in If blocks", function () {
    var ifBlock = new P.If("[x] > 1", "[y]", "[z]");
    var renamed = P.rename(ifBlock, { x: "a", y: "b", z: "c" });
    assert.strictEqual(renamed.rows[0].condition, "[a] > 1");
    assert.strictEqual(renamed.rows[0].value, "[b]");
    assert.strictEqual(renamed.otherwise, "[c]");
  });

  it("renames with function mapper", function () {
    var n = new P.Number("test", ["[Au] + [Ag]"]);
    var renamed = P.rename(n, function (name) {
      return name.toLowerCase() + "_grade";
    });
    assert.deepStrictEqual(renamed.expression, ["[au_grade] + [ag_grade]"]);
  });

  it("renames with regex mapper", function () {
    var n = new P.Number("test", ["[Au_est] + [Ag_est]"]);
    var renamed = P.rename(n, { _est: "_final" }, true);
    assert.deepStrictEqual(renamed.expression, ["[Au_final] + [Ag_final]"]);
  });
});

// ─── CalcSet tests ──────────────────────────────────────────────────────────

describe("CalcSet", function () {
  it("constructs and accesses items", function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
    ]);
    assert.strictEqual(cs.items.length, 2);
    assert.strictEqual(cs.get("Au").name, "Au");
    assert.strictEqual(cs.get("result").name, "result");
  });

  it("throws on missing item", function () {
    var cs = new P.CalcSet([new P.Variable("Au", [""])]);
    assert.throws(function () {
      cs.get("missing");
    }, /not found/);
  });

  it("serializes to dict", function () {
    var cs = new P.CalcSet([
      new P.Number("b", "[a]"),
      new P.Variable("a", [""]),
    ]);
    var d = cs.toDict();
    assert.strictEqual(d.type, "calculation-set");
    // Variables should come before calculations when sorted
    assert.strictEqual(d.items[0].type, "variable");
    assert.strictEqual(d.items[1].type, "calculation");
  });

  it("roundtrips through toDict/fromDict", function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
      new P.Filter("ore", "[result] > 1"),
    ]);
    var d = cs.toDict();
    var cs2 = P.CalcSet.fromDict(d);
    assert.strictEqual(cs2.items.length, 3);
    assert.strictEqual(cs2.get("Au") instanceof P.Variable, true);
    assert.strictEqual(cs2.get("result") instanceof P.Number, true);
    assert.strictEqual(cs2.get("ore") instanceof P.Filter, true);
  });

  it("toJSON produces valid JSON", function () {
    var cs = new P.CalcSet([new P.Variable("Au", [""])]);
    var json = cs.toJSON();
    var parsed = JSON.parse(json);
    assert.strictEqual(parsed.type, "calculation-set");
  });

  it("topologicalSort orders by dependencies", function () {
    var cs = new P.CalcSet([
      new P.Number("c", "[b] + 1"),
      new P.Number("b", "[a] + 1"),
      new P.Variable("a", [""]),
    ]);
    var sorted = cs.topologicalSort();
    var names = sorted.items.map(function (i) { return i.name; });
    assert.strictEqual(names.indexOf("a") < names.indexOf("b"), true);
    assert.strictEqual(names.indexOf("b") < names.indexOf("c"), true);
  });

  it("topologicalSort detects cycles", function () {
    var cs = new P.CalcSet([
      new P.Number("a", "[b]"),
      new P.Number("b", "[a]"),
    ]);
    assert.throws(function () {
      cs.topologicalSort();
    }, /Cyclic dependency/);
  });

  it("copies deeply", function () {
    var cs = new P.CalcSet([new P.Number("a", "[x]")]);
    var cs2 = cs.copy();
    cs2.items[0].name = "changed";
    assert.strictEqual(cs.items[0].name, "a");
  });

  it("renames items and variables", function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
    ]);
    var renamed = cs.rename(null, { Au: "Gold" });
    assert.strictEqual(renamed.get("Gold").name, "Gold");
    assert.deepStrictEqual(
      renamed.get("result").expression.filter(function (e) { return e !== ""; }),
      ["[Gold] * 2"]
    );
  });
});

// ─── Compression / lfcalc I/O tests ────────────────────────────────────────

describe("CalcSet I/O", function () {
  it("roundtrips through toLfcalc/readLfcalc", async function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
      new P.Filter("ore", "[result] > 1"),
    ]);
    var bytes = await cs.toLfcalc();
    // Check header
    for (var i = 0; i < P.HEADER.length; i++) {
      assert.strictEqual(bytes[i], P.HEADER[i]);
    }
    var cs2 = await P.CalcSet.readLfcalc(bytes);
    assert.strictEqual(cs2.items.length, 3);
    assert.strictEqual(cs2.get("Au") instanceof P.Variable, true);
    assert.strictEqual(cs2.get("result") instanceof P.Number, true);
  });

  it("writeLfcalc/readLfcalcPath roundtrip on disk", async function () {
    var cs = new P.CalcSet([
      new P.Variable("x", [""]),
      new P.Number("y", "[x] + 1"),
    ]);
    var tmpPath = path.join(__dirname, "fixtures", "_test_roundtrip.lfcalc");
    await cs.writeLfcalc(tmpPath);
    var cs2 = await P.CalcSet.readLfcalcPath(tmpPath);
    assert.strictEqual(cs2.get("x") instanceof P.Variable, true);
    assert.strictEqual(cs2.get("y") instanceof P.Number, true);
    fs.unlinkSync(tmpPath);
  });
});

// ─── Fixture roundtrip tests ────────────────────────────────────────────────

describe("Fixture roundtrip", function () {
  var fixtures = [
    "simple.lfcalc",
    "if_logic.lfcalc",
    "nested_if.lfcalc",
    "helpers.lfcalc",
    "comments.lfcalc",
    "empty.lfcalc",
    "multi_expression.lfcalc",
  ];

  fixtures.forEach(function (fixture) {
    it("reads Python-generated " + fixture, async function () {
      var filePath = path.join(FIXTURES_DIR, fixture);
      var cs = await P.CalcSet.readLfcalcPath(filePath);
      assert.strictEqual(cs instanceof P.CalcSet, true);
      // Re-serialize and read back
      var bytes = await cs.toLfcalc();
      var cs2 = await P.CalcSet.readLfcalc(bytes);
      assert.strictEqual(cs2.items.length, cs.items.length);
    });
  });

  it("simple.lfcalc has correct structure", async function () {
    var cs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "simple.lfcalc")
    );
    assert.strictEqual(cs.get("Au") instanceof P.Variable, true);
    assert.strictEqual(cs.get("Ag") instanceof P.Variable, true);
    assert.strictEqual(cs.get("Au_adjusted") instanceof P.Number, true);
    assert.strictEqual(cs.get("Ag_adjusted") instanceof P.Number, true);
    assert.strictEqual(cs.get("total") instanceof P.Number, true);
    assert.strictEqual(cs.get("is_ore") instanceof P.Filter, true);
  });

  it("if_logic.lfcalc has If blocks", async function () {
    var cs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "if_logic.lfcalc")
    );
    var capped = cs.get("Au_capped");
    var hasIf = capped.expression.some(function (e) { return e instanceof P.If; });
    assert.strictEqual(hasIf, true);
    var gradeClass = cs.get("grade_class");
    assert.strictEqual(gradeClass instanceof P.Category, true);
  });

  it("helpers.lfcalc has expected items", async function () {
    var cs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "helpers.lfcalc")
    );
    assert.strictEqual(cs.get("total_metals") instanceof P.Number, true);
    assert.strictEqual(cs.get("Au_content") instanceof P.Number, true);
    assert.strictEqual(cs.get("avg_precious") instanceof P.Number, true);
    assert.strictEqual(cs.get("ore_class") instanceof P.Category, true);
  });

  it("comments.lfcalc preserves comments", async function () {
    var cs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "comments.lfcalc")
    );
    var auVar = cs.get("Au");
    assert.strictEqual(auVar.commentItem, "Gold grade from drillholes");
    var diluted = cs.get("Au_diluted");
    assert.strictEqual(diluted.commentItem, "Diluted gold grade");
    assert.strictEqual(diluted.commentEquation, "Apply 10% dilution factor");
  });

  it("empty.lfcalc has no items", async function () {
    var cs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "empty.lfcalc")
    );
    assert.strictEqual(cs.items.length, 0);
  });
});

// ─── Helper function tests ──────────────────────────────────────────────────

describe("Helpers", function () {
  it("Sum returns expression string without name", function () {
    var expr = P.Sum(["Au", "Ag"]);
    assert.strictEqual(expr, "([Au] + [Ag])");
  });

  it("Sum returns NumberCalc with name", function () {
    var n = P.Sum(["Au", "Ag"], { name: "total" });
    assert.strictEqual(n instanceof P.Number, true);
    assert.strictEqual(n.name, "total");
  });

  it("Sum throws on empty input", function () {
    assert.throws(function () {
      P.Sum([]);
    }, /At least one variable/);
  });

  it("Product returns expression string", function () {
    assert.strictEqual(P.Product(["grade", "tonnage"]), "([grade] * [tonnage])");
  });

  it("Product returns NumberCalc with name", function () {
    var n = P.Product(["a", "b"], { name: "prod" });
    assert.strictEqual(n instanceof P.Number, true);
  });

  it("Average returns expression string", function () {
    assert.strictEqual(P.Average(["a", "b"]), "([a] + [b]) / 2");
  });

  it("WeightedSum returns expression string", function () {
    var expr = P.WeightedSum(["Au", "Ag"], [0.7, 0.3]);
    assert.strictEqual(expr, "([Au] * 0.7 + [Ag] * 0.3)");
  });

  it("WeightedSum throws on length mismatch", function () {
    assert.throws(function () {
      P.WeightedSum(["Au"], [0.7, 0.3]);
    }, /equal length/);
  });

  it("WeightedAverage returns expression string", function () {
    var expr = P.WeightedAverage(["Au", "Ag"], [0.7, 0.3]);
    assert.strictEqual(expr, "([Au] * 0.7 + [Ag] * 0.3) / (0.7 + 0.3)");
  });

  it("Normalize returns expression string", function () {
    var expr = P.Normalize("Au", 0, 10);
    assert.strictEqual(expr, "([Au] - 0) / (10 - 0)");
  });

  it("Normalize returns NumberCalc with name", function () {
    var n = P.Normalize("Au", 0, 10, { name: "Au_norm" });
    assert.strictEqual(n instanceof P.Number, true);
    assert.strictEqual(n.name, "Au_norm");
  });

  it("Scale returns expression string", function () {
    assert.strictEqual(P.Scale("Au", 0.001), "[Au] * 0.001");
  });

  it("Scale with string factor wraps in brackets", function () {
    assert.strictEqual(P.Scale("Au", "factor"), "[Au] * [factor]");
  });

  it("CategoryFromThresholds returns If without name", function () {
    var result = P.CategoryFromThresholds("Au", [1, 2], ["Low", "Med", "High"]);
    assert.strictEqual(result instanceof P.If, true);
    assert.strictEqual(result.rows.length, 2);
  });

  it("CategoryFromThresholds returns Category with name", function () {
    var result = P.CategoryFromThresholds("Au", [1, 2], ["Low", "Med", "High"], {
      name: "cls",
    });
    assert.strictEqual(result instanceof P.Category, true);
    assert.strictEqual(result.name, "cls");
  });

  it("CategoryFromThresholds throws on wrong category count", function () {
    assert.throws(function () {
      P.CategoryFromThresholds("Au", [1, 2], ["Low", "High"]);
    }, /one more element/);
  });

  it("helpers handle numeric variables", function () {
    var expr = P.Sum(["Au", 0.5]);
    assert.strictEqual(expr, "([Au] + 0.5)");
  });

  it("helpers handle function calls with ignoreFunctions", function () {
    var expr = P.Sum(["max([Au], 0)", "Ag"]);
    assert.strictEqual(expr, "(max([Au], 0) + [Ag])");
  });
});

// ─── Cross-language JSON comparison ─────────────────────────────────────────

describe("Cross-language JSON match", function () {
  it("JS-generated JSON matches Python fixture structure", async function () {
    // Build the same simple calcset as the Python fixture generator
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Variable("Ag", [""]),
      new P.Number("Au_adjusted", "[Au] * 0.95"),
      new P.Number("Ag_adjusted", "[Ag] * 0.85"),
      new P.Number("total", "[Au_adjusted] + [Ag_adjusted]"),
      new P.Filter("is_ore", "[total] > 0.5"),
    ]);
    var jsDict = cs.toDict();

    // Read the Python fixture
    var pyCs = await P.CalcSet.readLfcalcPath(
      path.join(FIXTURES_DIR, "simple.lfcalc")
    );
    var pyDict = pyCs.toDict();

    // Compare structure
    assert.strictEqual(jsDict.type, pyDict.type);
    assert.strictEqual(jsDict.items.length, pyDict.items.length);

    // Compare each item's type and name
    for (var i = 0; i < jsDict.items.length; i++) {
      assert.strictEqual(jsDict.items[i].type, pyDict.items[i].type);
      assert.strictEqual(jsDict.items[i].name, pyDict.items[i].name);
    }
  });

  it("JS-written lfcalc can be read back identically", async function () {
    var cs = new P.CalcSet([
      new P.Variable("x", [""]),
      new P.Number("y", "[x] * 2"),
      new P.Category("cls", [new P.If("[x] > 0", "pos", "neg")]),
      new P.Filter("valid", "[y] > 0"),
    ]);
    var bytes = await cs.toLfcalc();
    var cs2 = await P.CalcSet.readLfcalc(bytes);

    // Compare JSON representations
    var json1 = cs.toJSON(true, 2);
    var json2 = cs2.toJSON(true, 2);
    assert.strictEqual(json1, json2);
  });
});

// ─── Item.rename tests ─────────────────────────────────────────────────────

describe("Item.rename", function () {
  it("renames item name", function () {
    var n = new P.Number("old", "[x]");
    var renamed = n.rename("new");
    assert.strictEqual(renamed.name, "new");
    assert.strictEqual(n.name, "old"); // original unchanged
  });

  it("renames variables in expression via dict", function () {
    var n = new P.Number("calc", ["[Au] + [Ag]"]);
    var renamed = n.rename(null, { Au: "Gold", Ag: "Silver" });
    assert.deepStrictEqual(renamed.expression, ["[Gold] + [Silver]"]);
  });

  it("renames item name via variables when no explicit name", function () {
    var v = new P.Variable("Au", [""]);
    var renamed = v.rename(null, { Au: "Gold" });
    assert.strictEqual(renamed.name, "Gold");
  });
});

// ─── CalcSet.rename tests ───────────────────────────────────────────────────

describe("CalcSet.rename", function () {
  it("renames with items dict", function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
    ]);
    var renamed = cs.rename({ Au: "Gold" });
    assert.strictEqual(renamed.items[0].name, "Gold");
  });

  it("renames with variables dict", function () {
    var cs = new P.CalcSet([
      new P.Variable("Au", [""]),
      new P.Number("result", "[Au] * 2"),
    ]);
    var renamed = cs.rename(null, { Au: "Gold" });
    // Variable name should be renamed via variables mapping
    assert.strictEqual(renamed.items[0].name, "Gold");
    // Expressions should also be updated
    var expr = renamed.items[1].expression.filter(function (e) { return e !== ""; });
    assert.strictEqual(expr[0], "[Gold] * 2");
  });
});

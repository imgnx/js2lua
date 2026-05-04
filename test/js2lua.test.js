const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const rootDir = path.resolve(__dirname, "..");
const binPath = path.join(rootDir, "js2lua");

function runJs2Lua(args = [], options = {}) {
  return spawnSync(binPath, args, {
    cwd: rootDir,
    encoding: "utf8",
    input: options.input,
  });
}

function withTempDir(callback) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "js2lua-test-"));
  try {
    return callback(tempDir);
  } finally {
    fs.rmSync(tempDir, { force: true, recursive: true });
  }
}

describe("js2lua", () => {
  it("translates JavaScript-style formula code from stdin", () => {
    const js = `
const scale = Math.pow(2, 3);
let value = Math.max(scale, 4);
var missing = undefined;
function clamp(x) {
  if (x !== null && x < value) {
    return Math.floor(x);
  } else if (x === value || x != missing) {
    return Math.ceil(value);
  } else {
    // no value
    return Math.PI;
  }
}
for (let i = 0; i < value; i++) {
  console.log(i);
}
for (let j = 1; j <= 3; j++) {
  value = value + j;
}
`;

    const result = runJs2Lua([], { input: js });

    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.equal(
      result.stdout,
      `local scale = math.pow(2, 3)
local value = math.max(scale, 4)
local missing = nil
function clamp(x)
  if x ~= nil and x < value then
    return math.floor(x)
  elseif x == value or x ~= missing then
    return math.ceil(value)
  else
    -- no value
    return math.pi
end
end
for i = 0, value - 1 do
  -- console.log removed
end
for j = 1, 3 do
  value = value + j
end
`
    );
  });

  it("reads from an input file and writes to stdout", () => {
    withTempDir((tempDir) => {
      const inputPath = path.join(tempDir, "formula.js");
      fs.writeFileSync(inputPath, "const y = Math.sqrt(9);\n", "utf8");

      const result = runJs2Lua([inputPath]);

      assert.equal(result.status, 0);
      assert.equal(result.stderr, "");
      assert.equal(result.stdout, "local y = math.sqrt(9)\n");
    });
  });

  it("writes translated output to a file with -o", () => {
    withTempDir((tempDir) => {
      const inputPath = path.join(tempDir, "formula.js");
      const outputPath = path.join(tempDir, "formula.lua");
      fs.writeFileSync(inputPath, "let y = Math.abs(-2);\n", "utf8");

      const result = runJs2Lua([inputPath, "-o", outputPath]);

      assert.equal(result.status, 0);
      assert.equal(result.stdout, "");
      assert.equal(result.stderr, "");
      assert.equal(fs.readFileSync(outputPath, "utf8"), "local y = math.abs(-2)\n");
    });
  });

  it("prints extended usage with --help", () => {
    const result = runJs2Lua(["--help"]);

    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /^Usage:\n/);
    assert.match(result.stdout, /Supported conversions:/);
  });

  it("returns a clear error when the input file does not exist", () => {
    const result = runJs2Lua(["missing.js"]);

    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Error: file not found: missing\.js\n$/);
  });
});

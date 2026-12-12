const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "lmc.js"), "utf8");

function simulator() {
  const elements = new Map();
  function makeElement() {
    let value = "000";
    let text = "";
    const classList = { add() {}, remove() {}, toggle() {} };
    const listeners = {};
    return {
      get value() { return value; },
      set value(next) { value = String(next); },
      get textContent() { return text; },
      set textContent(next) { text = next; this.children = []; },
      children: [], appendChild(child) { this.children.push(child); },
      innerHTML: "", style: {}, classList,
      parentElement: { classList },
      addEventListener(type, handler) { listeners[type] = handler; },
      dispatchEvent(event) { listeners[event.type](event); },
      focus() { this.focused = true; },
      open: false, show() { this.open = true; }, close() { this.open = false; },
    };
  }
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, makeElement());
    }
    return elements.get(id);
  }
  let program = "";
  const session = {
    setMode() {}, setUseWrapMode() {}, removeMarker() {}, addMarker() {},
    getValue() { return program; },
  };
  const editor = {
    session, getSession() { return session; },
    setTheme() {}, setOptions() {}, resize() {},
  };
  const context = {
    window: { location: { href: "http://localhost/" }, addEventListener() {} },
    document: { getElementById: element, createElement: makeElement },
    AWS: { config: {}, CognitoIdentityServiceProvider: function () {} },
    ace: { edit: () => editor, require: () => ({ Range: function () {} }) },
    $: () => ({ sevenSeg() {} }),
    URLSearchParams, console: { log() {} },
    setTimeout() {}, setInterval() { return 1; }, clearInterval() {},
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {
    context, element,
    load(code) { program = code; context.load(); },
    step() { context.step(); },
  };
}

test("nested calls return in order without using RAM for return addresses", () => {
  const sim = simulator();
  sim.load("LDA #5\nJSR ADD_TWO\nOUT\nHLT\nADD_TWO JSR ADD_ONE\nJSR ADD_ONE\nRET\nADD_ONE ADD #1\nRET");
  assert.equal(sim.element("cell_1").value, "404");
  assert.equal(sim.element("cell_4").value, "407");
  const original = Array.from({ length: 10 }, (_, i) => sim.element("cell_" + i).value);
  sim.step();
  sim.step();
  assert.equal(sim.element("returnStackDepth").textContent, 1);
  sim.step();
  assert.equal(sim.element("returnStackDepth").textContent, 2);
  for (let i = 0; i < 8; i++) sim.step();
  assert.equal(sim.element("cell_91").value, "7");
  assert.equal(sim.element("returnStackDepth").textContent, 0);
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => sim.element("cell_" + i).value), original);
});

test("empty returns and the 101st nested call pause without changing the stack", () => {
  const sim = simulator();
  sim.load("RET");
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /underflow/i);
  assert.equal(sim.element("pc").value, "0");
  assert.equal(sim.element("returnStackDepth").textContent, 0);

  sim.load("JSR 0");
  for (let i = 0; i < 100; i++) sim.step();
  assert.equal(sim.element("returnStackDepth").textContent, 100);
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /overflow/i);
  assert.equal(sim.element("returnStackDepth").textContent, 100);
  assert.equal(sim.element("pc").value, "0");
  sim.load("RET");
  assert.equal(sim.element("returnStackDepth").textContent, 0);
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /underflow/i);
});

test("numeric, indirect and invalid call addresses are handled safely", () => {
  const sim = simulator();
  sim.load("JSR @PTR\nHLT\nDEST RET\nPTR DAT 2");
  assert.equal(sim.element("cell_0").value, "4@03");
  sim.step();
  assert.equal(sim.element("pc").value, "2");
  sim.step();
  assert.equal(sim.element("pc").value, "1");

  for (const code of ["JSR 100", "JSR MISSING", "JSR @PTR\nPTR DAT 100"]) {
    sim.load(code);
    sim.step();
    assert.match(sim.element("liveFeed").innerHTML, /valid address/i);
    assert.equal(sim.element("returnStackDepth").textContent, 0);
    assert.equal(sim.element("pc").value, "0");
  }
  sim.load("JSR 0");
  sim.element("cell_99").value = "400";
  sim.element("pc").value = "99";
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /no valid return address/i);
  assert.equal(sim.element("returnStackDepth").textContent, 0);
  assert.equal(sim.element("pc").value, "99");
});

test("new runs reset the return stack while steps and pause preserve it", () => {
  const sim = simulator();
  sim.load("JSR 0");
  sim.step();
  sim.context.pause();
  sim.context.pause();
  assert.equal(sim.element("returnStackDepth").textContent, 1);
  sim.context.run();
  assert.equal(sim.element("returnStackDepth").textContent, 0);
});

test("return stack dialog follows the example's nested calls, returns and reset", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const example = html.match(/<div id="code14"><!-- beautify ignore:start -->([\s\S]*?)<!-- beautify ignore:end -->/);
  assert.ok(example, "stack example is available in the program list");
  const sim = simulator();
  sim.load(example[1]);
  sim.context.showReturnStack();
  sim.context.showReturnStack();
  assert.equal(sim.element("returnStackDialog").open, true);
  assert.equal(sim.element("returnStackPointer").textContent, 0);
  assert.equal(sim.element("returnStackContents").textContent, "Empty");

  sim.step();
  sim.step();
  sim.step();
  assert.equal(sim.element("returnStackPointer").textContent, 3);
  assert.deepEqual(sim.element("returnStackContents").children.map(entry => entry.textContent), ["0: 01", "1: 05", "2: 07  <- top"]);
  sim.step();
  sim.step();
  sim.step();
  assert.equal(sim.element("returnStackPointer").textContent, 2);
  assert.deepEqual(sim.element("returnStackContents").children.map(entry => entry.textContent), ["0: 01", "1: 05  <- top"]);
  sim.step();
  sim.step();
  assert.equal(sim.element("returnStackContents").textContent, "Empty");
  sim.step();
  sim.step();
  assert.equal(sim.element("cell_91").value, "1");

  sim.load(example[1]);
  sim.step();
  sim.context.run();
  assert.equal(sim.element("returnStackPointer").textContent, 0);
  assert.equal(sim.element("returnStackContents").textContent, "Empty");
});

test("PHA and PLA use a separate LIFO stack while a subroutine is active", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const example = html.match(/<div id="code15"><!-- beautify ignore:start -->([\s\S]*?)<!-- beautify ignore:end -->/);
  assert.ok(example);
  const sim = simulator();
  sim.load(example[1]);
  assert.equal(sim.element("cell_1").value, "904");
  assert.equal(sim.element("cell_7").value, "905");
  for (let i = 0; i < 5; i++) sim.step();
  assert.equal(sim.element("returnStackPointer").textContent, 1);
  assert.equal(sim.element("accumulatorStackPointer").textContent, 2);
  assert.deepEqual(sim.element("accumulatorStackContents").children.map(entry => entry.textContent), ["0: 12", "1: 34  <- top"]);
  assert.equal(sim.element("acc").value, "34");
  sim.step();
  assert.equal(sim.element("acc").value, "34");
  assert.equal(sim.element("accumulatorStackPointer").textContent, 1);
  for (let i = 0; i < 4; i++) sim.step();
  assert.equal(sim.element("cell_91").value, "12");
  assert.equal(sim.element("returnStackPointer").textContent, 0);
  assert.equal(sim.element("accumulatorStackPointer").textContent, 0);
});

test("accumulator stack errors preserve the accumulator, pointer, and failing PC", () => {
  const sim = simulator();
  sim.load("PLA");
  sim.element("acc").value = "-7";
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /accumulator stack underflow/i);
  assert.equal(sim.element("acc").value, "-7");
  assert.equal(sim.element("pc").value, "0");

  sim.load("PHA\nBRA 0");
  sim.element("acc").value = "-7";
  for (let i = 0; i < 200; i++) sim.step();
  assert.equal(sim.element("accumulatorStackPointer").textContent, 100);
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /accumulator stack overflow/i);
  assert.equal(sim.element("acc").value, "-7");
  assert.equal(sim.element("accumulatorStackPointer").textContent, 100);
  assert.equal(sim.element("pc").value, "0");
  sim.context.run();
  assert.equal(sim.element("accumulatorStackPointer").textContent, 0);
  sim.load("PHA");
  sim.step();
  sim.load("PLA");
  assert.equal(sim.element("accumulatorStackPointer").textContent, 0);
  for (const instruction of ["PHA 1", "PLA 1", "LABEL PHA 1", "LABEL PLA 1"]) {
    sim.load(instruction);
    sim.step();
    assert.match(sim.element("liveFeed").innerHTML, /does not take an operand/i);
    assert.equal(sim.element("pc").value, "0");
  }
});

test("labelled stack instructions preserve exact accumulator values and survive pause", () => {
  const sim = simulator();
  sim.load("SAVE PHA\nLDA #0\nPLA\nHLT");
  assert.equal(sim.element("cell_0").value, "904");
  sim.element("acc").value = "-007";
  sim.step();
  sim.context.pause();
  sim.context.pause();
  assert.equal(sim.element("accumulatorStackPointer").textContent, 1);
  sim.step();
  assert.equal(sim.element("acc").value, "0");
  sim.step();
  assert.equal(sim.element("acc").value, "-007");
  assert.equal(sim.element("accumulatorStackContents").textContent, "Empty");
});

test("momentary button example turns LED 99 on while held and off on release", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const example = html.match(/<div id="code16"><!-- beautify ignore:start -->([\s\S]*?)<!-- beautify ignore:end -->/);
  assert.ok(example);
  const sim = simulator();
  sim.load(example[1]);
  for (let i = 0; i < 5; i++) sim.step();
  assert.equal(sim.element("cell_99").value, "0");
  assert.equal(sim.element("led-99").style.opacity, 0);

  const button = sim.element("momentarySwitch");
  button.dispatchEvent({ type: "keydown", key: " ", preventDefault() {} });
  assert.equal(sim.element("cell_94").value, "001");
  for (let i = 0; i < 6; i++) sim.step();
  assert.equal(sim.element("cell_99").value, "100");
  assert.equal(sim.element("led-99").style.opacity, 1);

  button.dispatchEvent({ type: "keyup", key: " ", preventDefault() {} });
  assert.equal(sim.element("cell_94").value, "000");
  for (let i = 0; i < 5; i++) sim.step();
  assert.equal(sim.element("cell_99").value, "0");
  assert.equal(sim.element("led-99").style.opacity, 0);
});

test("INP waits for the hardware input and OUT writes to RAM 91", () => {
  const sim = simulator();
  sim.load("INP\nOUT\nHLT");
  sim.step();
  assert.equal(sim.element("pc").value, "0");
  assert.match(sim.element("liveFeed").innerHTML, /waiting for input from RAM 90/i);

  sim.element("hardwareInput").value = "1000";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  assert.equal(sim.element("pc").value, "0");
  assert.match(sim.element("hardwareInputStatus").textContent, /-999 to 999/);

  sim.element("hardwareInput").value = "42";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  assert.equal(sim.element("pc").value, "1");
  assert.equal(sim.element("acc").value, "42");
  assert.equal(sim.element("cell_90").value, "42");

  sim.step();
  assert.equal(sim.element("pc").value, "2");
  assert.equal(sim.element("cell_91").value, "42");
});

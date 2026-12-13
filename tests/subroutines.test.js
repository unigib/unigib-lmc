const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "lmc.js"), "utf8");

function simulator() {
  const elements = new Map();
  const displays = new Map();
  function makeElement() {
    let value = "000";
    let text = "";
    const classes = new Set();
    const classList = {
      add(...names) { names.forEach(name => classes.add(name)); },
      remove(...names) { names.forEach(name => classes.delete(name)); },
      toggle(name, force) {
        const enabled = force === undefined ? !classes.has(name) : force;
        if (enabled) classes.add(name);
        else classes.delete(name);
        return enabled;
      },
      contains(name) { return classes.has(name); },
    };
    const listeners = {};
    return {
      get value() { return value; },
      set value(next) { value = String(next); },
      get textContent() { return text; },
      set textContent(next) { text = next; this.children = []; },
      children: [], appendChild(child) { this.children.push(child); },
      innerHTML: "", style: {}, classList,
      setAttribute() {},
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
    document: { getElementById: element, createElement: makeElement, body: makeElement() },
    localStorage: { getItem() { return null; }, setItem() {} },
    AWS: { config: {}, CognitoIdentityServiceProvider: function () {} },
    ace: { edit: () => editor, require: () => ({ Range: function () {} }) },
    $: selector => ({
      sevenSeg(options) {
        displays.set(selector, { ...displays.get(selector), ...options });
      },
    }),
    URLSearchParams, console: { log() {} },
    setTimeout() {}, setInterval() { return 1; }, clearInterval() {},
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {
    context, element, displays,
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
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);
  sim.step();
  assert.equal(sim.element("pc").value, "0");
  assert.match(sim.element("liveFeed").innerHTML, /waiting for input from RAM 90/i);
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), true);

  sim.element("hardwareInput").value = "1000";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  assert.equal(sim.element("pc").value, "0");
  assert.match(sim.element("hardwareInputStatus").textContent, /-999 to 999/);
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), true);

  sim.element("hardwareInput").value = "42";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  assert.equal(sim.element("pc").value, "1");
  assert.equal(sim.element("acc").value, "42");
  assert.equal(sim.element("cell_90").value, "42");
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);

  sim.step();
  assert.equal(sim.element("pc").value, "2");
  assert.equal(sim.element("cell_91").value, "42");
});

test("hardware displays use three digits and preserve signed and out-of-range values", () => {
  const sim = simulator();
  sim.load("HLT");
  sim.element("cell_90").value = "123";
  sim.element("cell_91").value = "456";
  sim.element("cell_92").value = "789";
  sim.element("cell_93").value = "-42";
  sim.context.updateHardwareController();

  for (const address of [90, 91, 92, 93]) {
    assert.equal(sim.displays.get("#segment-" + address).digits, 3);
  }
  assert.equal(sim.displays.get("#segment-90").value, "123");
  assert.equal(sim.displays.get("#segment-91").value, "456");
  assert.equal(sim.displays.get("#segment-92").value, "789");
  assert.equal(sim.displays.get("#segment-93").value, "-42");

  sim.element("cell_92").value = "1000";
  sim.element("cell_93").value = "-100";
  sim.context.updateHardwareController();
  assert.equal(sim.displays.get("#segment-92").value, "---");
  assert.equal(sim.displays.get("#segment-93").value, "---");
});

test("seven-segment digits render a minus sign using only the middle segment", () => {
  const widgets = {};
  const $ = value => ({ value, prependTo() {} });
  $.widget = (name, widget) => { widgets[name] = widget; };
  const plugin = fs.readFileSync(path.join(__dirname, "..", "js", "sevenSeg.js"), "utf8");
  vm.runInNewContext(plugin, { jQuery: $ });
  const fills = [];
  const digit = {
    options: {},
    jqSegments: { children: () => ({ each: callback => {
      for (let i = 0; i < 7; i++) callback(i, i);
    } }) },
    jqSvgElement: { find: () => null },
    _getSegments: widgets["bw.sevenSegDigit"]._getSegments,
    _setSvgElementFill(element, on) { fills.push(Boolean(on)); },
  };
  widgets["bw.sevenSegDigit"].displayValue.call(digit, "-");
  assert.deepEqual(fills.slice(0, 7), [false, false, false, false, false, false, true]);
});

test("IRQ executes ISR1 and RTI restores registers and an interrupted subroutine", () => {
  const sim = simulator();
  sim.load("LDA #7\nJSR WORK\nOUT\nHLT\nWORK ADD #1\nRET\nISR1 LDA #45\nSTA 92\nJSR HELPER\nRTI\nHELPER LDA #9\nRET");
  sim.step();
  sim.step();
  const registers = ["pc", "mar", "mdr", "cir", "acc"];
  const saved = registers.map(name => sim.element(name).value);
  const switchValue = sim.element("cell_94").value;

  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.equal(sim.element("pc").value, "6");
  assert.equal(sim.element("cell_94").value, switchValue);
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.match(sim.element("irqStatus").textContent, /ignored/i);
  for (let i = 0; i < 6; i++) sim.step();

  assert.deepEqual(registers.map(name => sim.element(name).value), saved);
  assert.equal(sim.element("returnStackDepth").textContent, 1);
  assert.equal(sim.element("cell_92").value, "45");
  sim.step();
  sim.step();
  sim.step();
  assert.equal(sim.element("cell_91").value, "8");
});

test("IRQ and RTI report invalid states and reset on load or run", () => {
  const sim = simulator();
  sim.load("RTI");
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.match(sim.element("irqStatus").textContent, /unavailable/i);
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /no active interrupt/i);
  assert.equal(sim.element("pc").value, "0");

  sim.load("HLT\nISR1 RTI");
  sim.step();
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.match(sim.element("irqStatus").textContent, /halted/i);

  sim.load("BRA 0\nISR1 JSR WORK\nRTI\nWORK RTI");
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  sim.step();
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /subroutines to return/i);
  assert.equal(sim.element("pc").value, "3");
  sim.context.run();
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.match(sim.element("irqStatus").textContent, /accepted/i);
  sim.load("RTI 1");
  sim.step();
  assert.match(sim.element("liveFeed").innerHTML, /does not take an operand/i);
});

test("IRQ preserves a waiting INP and resumes it after the handler", () => {
  const sim = simulator();
  sim.load("INP\nOUT\nHLT\nISR1 LDA #12\nRTI");
  sim.context.run();
  sim.context.processInstruction();
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), true);
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);
  sim.context.pause();
  assert.equal(sim.element("pc").value, "3");
  sim.context.processInstruction();
  sim.context.processInstruction();
  assert.equal(sim.element("pc").value, "0");
  assert.match(sim.element("hardwareInputStatus").textContent, /waiting for INP/i);
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), true);

  sim.element("hardwareInput").value = "42";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);
  sim.context.processInstruction();
  sim.context.processInstruction();
  assert.equal(sim.element("cell_91").value, "42");
});

test("loading or restarting clears the waiting input indication", () => {
  const sim = simulator();
  sim.load("INP");
  sim.step();
  sim.load("INP");
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);
  sim.step();
  sim.context.run();
  assert.equal(sim.element("hardwareInputForm").classList.contains("waiting"), false);
});

test("input queued during an IRQ is available when returning to the interrupted INP", () => {
  const sim = simulator();
  sim.load("INP\nOUT\nHLT\nISR1 LDA #12\nRTI");
  sim.step();
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  sim.element("hardwareInput").value = "24";
  sim.element("hardwareInputForm").dispatchEvent({ type: "submit", preventDefault() {} });
  sim.step();
  sim.step();
  assert.equal(sim.element("pc").value, "0");
  sim.step();
  sim.step();
  assert.equal(sim.element("cell_91").value, "24");
});

test("IRQ example increments the interrupt counter and resumes the main loop", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const example = html.match(/<div id="code17"><!-- beautify ignore:start -->([\s\S]*?)<!-- beautify ignore:end -->/);
  assert.ok(example);
  const sim = simulator();
  sim.load(example[1]);
  for (let i = 0; i < 5; i++) sim.step();
  sim.element("irqSwitch").dispatchEvent({ type: "click" });
  for (let i = 0; i < 5; i++) sim.step();
  assert.equal(sim.element("cell_92").value, "1");
  for (let i = 0; i < 5; i++) sim.step();
  assert.equal(sim.element("cell_93").value, "2");
});

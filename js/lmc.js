//LMC Simulator - CPU and FDE Cycle by 101Computing.net 
//LMC Simulator - Enhanced by UniGib 2025


// Cognito authentication
const url = window.location.href
const replacedURL = url.replace('#', '&')
const finalURL = new URLSearchParams(replacedURL)
const searchParams = new URLSearchParams(replacedURL);

var accessToken = finalURL.get('access_token')
var idToken = finalURL.get("id_token")
var UserName, UserEmail;

//const paramsString = window.location.search;
// console.log(paramsString);
//const searchParams = new URLSearchParams(paramsString);

for (const p of searchParams) {
  console.log(p);
}

console.log(searchParams.has("code")); // "bar"

//var accessToken = searchParams.get('code')


// Change - Your region
aws_region = 'eu-west-2';
AWS.config.region = aws_region; 

AWS.config.apiVersions = {
    cognitoidentityserviceprovider: '2016-04-18'
}; 

var cognitoidentityserviceprovider = new AWS.CognitoIdentityServiceProvider(); 


var params = {
    AccessToken:  accessToken
};

console.log(url);
console.log(accessToken);

// Reference for code based auth coming up
// https://cs-unigib.org/LMC.html?code=3c209b53-be8a-4ff3-ad1d-7d9233c52947


//authenticate();


async function authenticate() { 

await cognitoidentityserviceprovider.getUser(params, function(err, data) {
    if (err) 
    {
        // Change - Link to the Home Page 
        console.log("Login failed");
        console.log("err");
       // window.location.href = '/index.html'
    }
    else 
    {
        console.log("Success login");
        console.log(data);

        for(var i = 0; i < data.UserAttributes.length; i++)
        {
            if(data.UserAttributes[i].Name == 'name')
            {
                UserName = data.UserAttributes[i].Value;
            }
        }

        for(var j = 0; j < data.UserAttributes.length; j++)
        {
            if(data.UserAttributes[j].Name == 'email')
            {
                UserEmail = data.UserAttributes[j].Value;
            }
        }

    }
}); }



var clock = 50;
var timelapse = 10000;
var paused = true;
var lookupTable = {
  "ADD": "1",
  "SUB": "2",
  "LDA": "5",
  "STA": "3",
  "HLT": "000",
  "INP": "901",
  "OUT": "902",
  "BRA": "6",
  "BRZ": "7",
  "BRP": "8",
  "JSR": "4",
  "RET": "903",
  "PHA": "904",
  "PLA": "905",
  "RTI": "906"
};

// --- Stored password hash (SHA-256 of "secret123") ---
const storedHash = "d1d2c80fe530c3bd77c6cfd4e44ed94b562dd8fce39e83a12f57134a648193d2"; // Replace with real hashunigib

// Hashing function using Web Crypto API

async function sha256(message) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

async function login() {
  return;  
  const input = prompt("Enter the password:");
    if (!input) {
      alert("Sign-in cancelled.");
      window.location.replace("https://101computing.net/LMC");    
      
    }

    const inputHash = await sha256(input);

    if (inputHash === storedHash) {
        //alert("Access granted.");
        return;
    } else {
        console.log("Access denied.");
        window.location.replace("https://101computing.net/LMC");

        return;
    }
}

login();

const themeToggleButton = document.getElementById("themeToggle");
const savedTheme = localStorage.getItem("lmc-theme");

if (savedTheme === "light") {
  document.body.classList.add("light-theme");
}

function updateThemeToggle() {
  const isLightTheme = document.body.classList.contains("light-theme");
  const targetTheme = isLightTheme ? "dark" : "light";
  themeToggleButton.textContent = isLightTheme ? "Light mode" : "Dark mode";
  themeToggleButton.title = `Switch to ${targetTheme} mode`;
  themeToggleButton.setAttribute("aria-pressed", String(isLightTheme));
}

updateThemeToggle();
themeToggleButton.addEventListener("click", function () {
  const isLightTheme = document.body.classList.toggle("light-theme");
  const targetTheme = isLightTheme ? "dark" : "light";
  localStorage.setItem("lmc-theme", isLightTheme ? "light" : "dark");
  updateThemeToggle();

  if (typeof aceEditor !== "undefined" && aceEditor) {
    aceEditor.setTheme(isLightTheme ? "ace/theme/chrome" : "ace/theme/twilight");
  }
});

/*
try {
  await getCurrentUser();
} catch {
  window.location = "login.html";
}
  */


// Create a line number  lookup for RAM loader. 
var lineNumberLookup = [];

var labels = {};
var labelTypes = {};  // Better way of doing this but hey ho
var inp;
var carryOn, pc;
var cycles = 0;
const returnStack = [];
const returnStackCapacity = 100;
const accumulatorStack = [];
const accumulatorStackCapacity = 100;

function updateStackDisplay(stack, prefix, formatValue) {
  document.getElementById(prefix + "Pointer").textContent = stack.length;
  var contents = document.getElementById(prefix + "Contents");
  contents.textContent = "";
  if (stack.length === 0) {
    contents.textContent = "Empty";
    return;
  }
  stack.forEach(function (value, index) {
    var entry = document.createElement("div");
    entry.className = "stack-entry";
    entry.textContent = index + ": " + formatValue(value) + (index === stack.length - 1 ? "  <- top" : "");
    contents.appendChild(entry);
  });
}

function updateReturnStackDepth() {
  document.getElementById("returnStackDepth").textContent = returnStack.length;
  updateStackDisplay(returnStack, "returnStack", function (address) { return pad(address, 2); });
}

function updateAccumulatorStack() {
  updateStackDisplay(accumulatorStack, "accumulatorStack", function (value) { return value; });
}

function showReturnStack() {
  updateReturnStackDepth();
  updateAccumulatorStack();
  var dialog = document.getElementById("returnStackDialog");
  if (!dialog.open) dialog.show();
}

function resetStacks() {
  returnStack.length = 0;
  accumulatorStack.length = 0;
  updateReturnStackDepth();
  updateAccumulatorStack();
}

function encodeInstruction(opcode, operand) {
  if (opcode === "JSR") {
    var match = /^([@#]?)(\d{1,2})$/.exec(String(operand));
    if (match) return lookupTable[opcode] + match[1] + pad(match[2], 2);
  }
  return lookupTable[opcode] + operand;
}

function pauseOnInstructionError(address, message) {
  document.getElementById("pc").value = address;
  log("   Error: " + message + " Program paused.");
  cycles++;
  clearInterval(carryOn);
  paused = true;
  document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
}

// holds text file for latest load 
var externalFile = "";

var editorID = document.getElementById('ace-editor-id');

var aceEditor = ace.edit("ace-editor-id");
aceEditor.setTheme(document.body.classList.contains("light-theme") ? "ace/theme/chrome" : "ace/theme/twilight");


aceEditor.session.setMode("ace/mode/lmc");
aceEditor.getSession().setMode("ace/mode/lmc");


aceEditor.getSession().setUseWrapMode(true);

aceEditor.setOptions({
  enableBasicAutocompletion: true,
  enableSnippets: true,
  enableLiveAutocompletion: true
});

// This is the current line number - default will always be 1 on the load.
var CurrentExecutionLine = 1
// Code size
var CodeLength = 0
var CodeEditorSize = 20
var currentLineMarker = 0
var activeRAMAddress = null
let pendingInputValue = null;
let waitingForInput = false;
let resumeAfterInput = false;
let interruptAddress = null;
let interruptContext = null;
let halted = false;

// Globals for the switch 
const toggle = document.getElementById("toggleSwitch");
const statusText = document.getElementById("statusText");

toggle.addEventListener("click", function () {

  statusText.textContent = toggle.checked ? "ON" : "OFF";
  console.log("User clicked on the toggle switch");
  toggleSwitchUpdate()
}, false);

const momentarySwitch = document.getElementById("momentarySwitch");
let momentaryPointerId = null;
let momentaryKey = null;

const hardwareInputForm = document.getElementById("hardwareInputForm");
const hardwareInput = document.getElementById("hardwareInput");
const hardwareInputStatus = document.getElementById("hardwareInputStatus");
const irqStatus = document.getElementById("irqStatus");

function setWaitingForInput(waiting) {
  waitingForInput = waiting;
  hardwareInputForm.classList.toggle("waiting", waiting);
}

document.getElementById("irqSwitch").addEventListener("click", requestInterrupt);

function requestInterrupt() {
  if (interruptContext !== null) {
    irqStatus.textContent = "IRQ ignored: ISR1 is already active.";
    return;
  }
  if (interruptAddress === null) {
    irqStatus.textContent = "IRQ unavailable: load a program with an ISR1 instruction.";
    return;
  }
  if (halted) {
    irqStatus.textContent = "IRQ unavailable: the program has halted. Start a new run.";
    return;
  }
  const returnAddress = Number(document.getElementById("pc").value);
  if (!Number.isInteger(returnAddress) || returnAddress < 0 || returnAddress > 99) {
    irqStatus.textContent = "IRQ unavailable: the current PC is not a valid RAM address.";
    return;
  }

  interruptContext = {
    pc: document.getElementById("pc").value,
    mar: document.getElementById("mar").value,
    mdr: document.getElementById("mdr").value,
    cir: document.getElementById("cir").value,
    acc: document.getElementById("acc").value,
    waitingForInput: waitingForInput,
    resumeAfterInput: resumeAfterInput,
    returnStackDepth: returnStack.length
  };
  setWaitingForInput(false);
  resumeAfterInput = false;
  pc = interruptAddress;
  document.getElementById("pc").value = pc;
  setActiveRAMCell(pc);
  runningLineSwitch(true, lineNumberLookup[pc]);
  log("IRQ: saved CPU registers and jumped to ISR1 at address " + pc + ".");
  irqStatus.textContent = "IRQ accepted: executing ISR1.";
}

hardwareInputForm.addEventListener("submit", function (event) {
  event.preventDefault();
  const value = Number(hardwareInput.value);
  if (hardwareInput.value.trim() === "" || !Number.isInteger(value) || value < -999 || value > 999) {
    hardwareInputStatus.textContent = "Enter a whole number from -999 to 999.";
    hardwareInput.focus();
    return;
  }
  if (pendingInputValue !== null) {
    hardwareInputStatus.textContent = "An input is already queued for the next INP instruction.";
    hardwareInput.focus();
    return;
  }

  pendingInputValue = value;
  document.getElementById("cell_90").value = String(value);
  hardwareInput.value = "";
  updateHardwareController();
  hardwareInputStatus.textContent = waitingForInput
    ? "Input accepted at RAM 90."
    : "Input queued for the next INP instruction.";

  if (waitingForInput) {
    const shouldResume = resumeAfterInput;
    setWaitingForInput(false);
    resumeAfterInput = false;
    if (shouldResume) {
      resumeProgramAfterInput();
    } else {
      step();
    }
  }
});

function momentarySwitchUpdate() {
  const pressed = momentaryPointerId !== null || momentaryKey !== null;
  document.getElementById("cell_94").value = pressed ? "001" : "000";
  momentarySwitch.classList.toggle("pressed", pressed);
}

momentarySwitch.addEventListener("pointerdown", function (event) {
  if (!event.isPrimary || event.button !== 0 || momentaryPointerId !== null) return;
  momentaryPointerId = event.pointerId;
  momentarySwitch.setPointerCapture(event.pointerId);
  momentarySwitchUpdate();
});

function releaseMomentaryPointer(event) {
  if (event.pointerId !== momentaryPointerId) return;
  momentaryPointerId = null;
  momentarySwitchUpdate();
}

momentarySwitch.addEventListener("pointerup", releaseMomentaryPointer);
momentarySwitch.addEventListener("pointercancel", releaseMomentaryPointer);
momentarySwitch.addEventListener("lostpointercapture", releaseMomentaryPointer);
momentarySwitch.addEventListener("keydown", function (event) {
  if ((event.key === " " || event.key === "Enter") && momentaryKey === null) {
    event.preventDefault();
    momentaryKey = event.key;
    momentarySwitchUpdate();
  }
});
momentarySwitch.addEventListener("keyup", function (event) {
  if (event.key === momentaryKey) {
    event.preventDefault();
    momentaryKey = null;
    momentarySwitchUpdate();
  }
});
function releaseMomentarySwitch() {
  momentaryPointerId = null;
  momentaryKey = null;
  momentarySwitchUpdate();
}
momentarySwitch.addEventListener("blur", releaseMomentarySwitch);
window.addEventListener("blur", releaseMomentarySwitch);

resetCounters();

function resetCounters() {
  Set7SegCounter(0, "segment-90");
  Set7SegCounter(0, "segment-91");
  Set7SegCounter(0, "segment-92");
  Set7SegCounter(0, "segment-93");
  // LED Updates x 4 99,98,97,96
  var cc = 99;

  var interval = 1;

  for (var cc = 99; cc > 95; cc--) {

    var ledVal = document.getElementById("cell_" + cc).value;
    setLEDBrightness("led-" + cc, 100);

  }

}




function Set7SegCounter(num, displayId) {
  const value = Number(num);
  let displayValue = pad(value, 3);
  if (!Number.isFinite(value) || value < -99 || value > 999) {
    displayValue = "---";
  } else if (value < 0) {
    displayValue = "-" + pad(Math.abs(value), 2);
  }
  $("#" + displayId).sevenSeg({ digits: 3 });
  $("#" + displayId).sevenSeg({ value: displayValue });
}

function toggleSwitchUpdate() {
  if (statusText.style.color = toggle.checked) {
    // Set the memory value
    document.getElementById("cell_95").value = '001';
  }
  else {
    // Set the memory value
    document.getElementById("cell_95").value = '000';
  }


  //alert(statusText.style.color = toggle.checked);
}

// This will update the hardware components based on memory settings
// Also updates the switch memory location

function updateHardwareController() {

  // LED Updates x 4 99,98,97,96
  var cc = 99;

  var interval = 1;

  for (var cc = 99; cc > 95; cc--) {

    var ledVal = document.getElementById("cell_" + cc).value;
    setLEDBrightness("led-" + cc, ledVal);

  }

  Set7SegCounter(document.getElementById("cell_90").value, "segment-90");
  Set7SegCounter(document.getElementById("cell_91").value, "segment-91");
  Set7SegCounter(document.getElementById("cell_92").value, "segment-92");
  Set7SegCounter(document.getElementById("cell_93").value, "segment-93");

  toggleSwitchUpdate()
  momentarySwitchUpdate();

  // 7 Segment with 3 digits

}

// This will update the LEDs based on the current RAM settings
function switchLED(state) {

  var cc = 99;

  var interval = 1;

  for (var cc = 99; cc > 90; cc--) {

    var ledVal = document.getElementById("cell_" + cc).value;
    if (state)
      setLEDBrightness("led-" + cc, 100);
    else
      setLEDBrightness("led-" + cc, 0);

  }
}

function pad(num, size) {
  num = num.toString();
  while (num.length < size) num = "0" + num;
  return num;
}

switchLED(true);

// Function to set brightness of a specific LED
function setLEDBrightness(id, value) {
  // value: 0100 (%)
  const led = document.getElementById(id);
  if (!led) return;

  const brightness = Math.max(0, Math.min(100, value)); // clamp
  const opacity = brightness / 100; // scale to 01

  led.style.opacity = opacity;
  led.style.filter = `brightness(${0.5 + opacity})`; // optional glow
}



function clearRunningLine() {


}


function highlightCellOff(cellid) {
  document.getElementById(cellid).style.backgroundColor = "transparent";
}

function highlightCell(cellid) {
  document.getElementById(cellid).style.backgroundColor = "#FF33FF";
  var tmp = setTimeout(function () { highlightCellOff(cellid) }, timelapse / clock);
}


// Dump all variables etc into the Live Feed window
function dump() {


  var txt = "Dump Labels: <br/><br/>";
  for (const [key, value] of Object.entries(labels)) {

    var line = key + " = " + value + " " + labelTypes[key] + "<br/>";
    console.log(key, value);

    txt = txt + line
  }



  document.getElementById("liveFeed").innerHTML = txt;

}


function log(txt, reset = false) {

  if (reset) {
    document.getElementById("liveFeed").innerHTML = txt.replace("   ", "&nbsp;&nbsp;&nbsp;") + "<br/>";
  } else {
    document.getElementById("liveFeed").innerHTML = document.getElementById("liveFeed").innerHTML + txt.replace("   ", "&nbsp;&nbsp;&nbsp;") + "<br/>";
  }

}

// Look through current loaded prog and create a working array
// We need to take out the : char from any array - its just a convention but it needs to be gone

function scanCode() {

  // Reset the label dicts
  labels = {};
  labelTypes = {};

  var counter = 0
  var code = aceEditor.getSession().getValue();
  // /var code = document.getElementById("ace-editor-id").value.toUpperCase();
  var lines = code.split('\n');



  for (var i = 0; i < lines.length; i++) {


    // Remove our comments!
    var line = stripComment(lines[i].trim());

    if (line != "") {

      var instruction = line.split(/\s+/);
      if (instruction.length == 2) {

        if (instruction[1] == "DAT") {
          labels[instruction[0]] = counter;
          labelTypes[instruction[0]] = "Data";
          document.getElementById("cell_" + counter).value = 0;
        } else if (!(instruction[0] in lookupTable)) {
          label_str = instruction[0].replace(/:/, ''); // Remove the : if it exists
          labels[label_str] = counter;
          labelTypes[label_str] = "Location";

        }
      }
      if (instruction.length == 3) {
        if (instruction[1] == "DAT") {
          labels[instruction[0]] = counter;
          labelTypes[instruction[0]] = "Data";
          document.getElementById("cell_" + counter).value = instruction[2];
        } else if (!(instruction[0] in lookupTable)) {
          label_str = instruction[0].replace(/:/, ''); // Remove the : if it exists
          labels[label_str] = counter;
          labelTypes[label_str] = "Location";


        }
      }
      counter++;
    }
  }

}

function resetRAM() {
  for (var i = 0; i <= 99; i++) {
    var cell = document.getElementById("cell_" + i);
    cell.value = "000";
    cell.parentElement.classList.remove("ram-code", "ram-data", "ram-data-start");
  }
  activeRAMAddress = null;
}

function updateRAMCellTypes() {
  var dataAddresses = {};
  for (var label in labels) {
    if (labelTypes[label] == "Data") {
      dataAddresses[labels[label]] = true;
    }
  }

  var previousCellType = null;
  for (var i = 0; i <= 99; i++) {
    var cell = document.getElementById("cell_" + i);
    var cellType = dataAddresses[i] ? "data" : lineNumberLookup[i] !== undefined ? "code" : null;

    if (cellType) {
      cell.parentElement.classList.add("ram-" + cellType);
      if (cellType == "data" && previousCellType != "data") {
        cell.parentElement.classList.add("ram-data-start");
      }
    }

    previousCellType = cellType;
  }
}

function setActiveRAMCell(address) {
  if (activeRAMAddress !== null) {
    document.getElementById("cell_" + activeRAMAddress).parentElement.classList.remove("ram-active");
  }
  activeRAMAddress = null;

  if (address >= 0 && address <= 99 && lineNumberLookup[address] !== undefined) {
    document.getElementById("cell_" + address).parentElement.classList.add("ram-active");
    activeRAMAddress = address;
  }
}

const stripComment = (line) => {
  // Remove block comments /* ... */
  let cleaned = line.replace(/\/\*.*?\*\//g, "");

  // Remove single-line comments // ...
  cleaned = cleaned.replace(/\/\/.*$/g, "");

  // Remove semicolon comments ; ...
  cleaned = cleaned.replace(/;.*$/g, "");

  // Trim whitespace
  return cleaned.trim();
};

// Examples
console.log(stripComment("; INP"));              // "INP"
console.log(stripComment("// INP"));             // "INP"
console.log(stripComment("/* hello */ INP"));    // "INP"
console.log(stripComment("LDA 10 ; load value"));// "LDA 10"

// Load the current editor into RAM
function load() {



  runningLineSwitch(false, 0)
  clearInterval(carryOn);

  paused = true;
  document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
  cycles = 0;
  resetStacks();
  interruptAddress = null;
  interruptContext = null;
  halted = false;
  irqStatus.textContent = "IRQ ready when ISR1 is loaded.";

  //Reset Registers
  document.getElementById("pc").value = "00";
  document.getElementById("mar").value = "00";
  document.getElementById("mdr").value = "00";
  document.getElementById("cir").value = "00";
  document.getElementById("acc").value = "00";
  pendingInputValue = null;
  setWaitingForInput(false);
  resumeAfterInput = false;
  hardwareInput.value = "";
  hardwareInputStatus.textContent = "Enter a value for the next INP instruction.";
  document.getElementById("liveFeed").innerHTML = "";

  // Clear the line number dictionary
  lineNumberLookup.length = 0;

  //reset RAM
  resetRAM();

  resetCounters();  /* Keep switch postion as it is */
  //scan code for labels
  scanCode();

  //Load program in RAM
  var counter = 0
  var code = aceEditor.getSession().getValue();
  var lineCount = 0;

  //var code = document.getElementById("ace-editor-id").value.toUpperCase();
  var lines = code.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();

    // We need to include a blank line as well as that is allowed - execution wise it wont be 
    // executed but we still need to count it 

    // Check for comments

    line = stripComment(line);

    var instruction = line.split(/\s+/);


    if (line != "") {


      if (instruction.length == 3) {
        // This means we must have a data label 
        var label = instruction[0];
        var opcode = instruction[1];
        var operand = instruction[2];

        label_str = instruction[0].replace(/:/, ''); // Remove the : if it exists
        labels[label_str] = counter;


        if (operand in labels) operand = labels[operand];
        //Indirect Addressing
        if (operand.length > 1) {
          if (operand.substring(0, 1) == "@") {
            operand = operand.substring(1);
            if (isNaN(operand)) {
              if (operand in labels) operand = "@" + labels[operand];
            } else {
              operand = "@" + operand;
            }
          } else if (operand.substring(0, 1) == "#") {
            operand = operand.substring(1);
            if (isNaN(operand)) {
              if (operand in labels) operand = "#" + labels[operand];
            } else {
              operand = "#" + operand;
            }
          }
        }

        if (opcode in lookupTable) {
          var encode = encodeInstruction(opcode, operand);
          document.getElementById("cell_" + counter).value = encode;

          // Add the line number for the highlighter
          lineNumberLookup[counter] = lineCount;

          counter++;
        } else if (opcode == "DAT") {
          counter++;
        } else {
          log("Error at line " + counter + " - Instruction not recognised");
        }

      } else if (instruction.length == 2) {
        if (instruction[0] in lookupTable) {
          var opcode = instruction[0];
          var operand = instruction[1];

          if (operand in labels) operand = labels[operand];
          //Indirect Addressing
          if (operand.length > 1) {
            if (operand.substring(0, 1) == "@") {
              operand = operand.substring(1);
              if (isNaN(operand)) {
                if (operand in labels) operand = "@" + labels[operand];
              } else {
                operand = "@" + operand;
              }
            } else if (operand.substring(0, 1) == "#") {
              operand = operand.substring(1);
              if (isNaN(operand)) {
                if (operand in labels) operand = "#" + labels[operand];
              } else {
                operand = "#" + operand;
              }
            }
          }


          var encode = encodeInstruction(opcode, operand);
          document.getElementById("cell_" + counter).value = encode;

          // Add the line number for the highlighter
          lineNumberLookup[counter] = lineCount;

          counter++;
        } else {

          // Label pattern here - LOOP Instrunction
          // We can accept a label without a : character since it seems to be ok - but the editor would prefer it. 

          label_str = instruction[0].replace(/:/, ''); // Remove the : if it exists
          labels[label_str] = counter;

          var opcode = instruction[1];
          if (opcode in lookupTable) {
            var encode = lookupTable[opcode]
            document.getElementById("cell_" + counter).value = encode;

            // Add the line number for the highlighter
            lineNumberLookup[counter] = lineCount;

            counter++
          } else if (instruction[1] == "DAT") {
            counter++;
          } else {
            log("Error at line " + counter + " - Instruction not recognised");
          }
        }

      } else {
        if (line in lookupTable) {
          document.getElementById("cell_" + counter).value = lookupTable[line];

          // Add the line number for the highlighter
          lineNumberLookup[counter] = lineCount;

          counter++;
        } else {
          log("Error at line " + counter + " - Instruction not recognised");
        }
      }
    }
    else {
      console.log("Line is blank - valid")
    }
    lineCount++;
  }
  momentarySwitchUpdate();
  updateRAMCellTypes();
  updateHardwareController();
  if (labelTypes.ISR1 === "Location" && lineNumberLookup[labels.ISR1] !== undefined) {
    interruptAddress = labels.ISR1;
    irqStatus.textContent = "IRQ ready: ISR1 at RAM " + pad(interruptAddress, 2) + ".";
  } else {
    irqStatus.textContent = "IRQ unavailable: no ISR1 instruction is loaded.";
  }
  if (lineNumberLookup[0] !== undefined) {
    setActiveRAMCell(0);
    runningLineSwitch(true, lineNumberLookup[0]);
  }
  console.log("Code loaded into RAM");
  console.log(lineNumberLookup);
  aceEditor.resize(); //maybe unnecessary
}

// Process instruction - 


function processInstruction() {
  pc = parseInt(document.getElementById("pc").value);
  var executedAddress = pc;
  highlightCell("cell_" + pc);

  var editorLineNumber = lineNumberLookup[pc]
  console.log("editorLineNumber: " + editorLineNumber)

  //Fetch Instruction
  log("----------------------------------------------", true);
  log("Fetching instruction...");


  var instruction = document.getElementById("cell_" + pc).value;
  log("   Set MAR to value held by Program Counter: " + pc);
  document.getElementById("mar").value = pc;
  log("   Increment Program Counter by 1");
  pc++;
  document.getElementById("pc").value = pc;
  log("   Fetch instruction from address stored in the MAR");
  log("   Fetched instruction: " + instruction + " stored in the MDR");
  log("   Copy instruction from the MDR to the CIR");
  document.getElementById("mdr").value = instruction;
  document.getElementById("cir").value = instruction;

  log("Decoding instruction stored in CIR...");

  // Halt instruction
  if (instruction == "000") {
    log("   HLT");
    log("Executing Instruction...");
    log("   Program stopped");
    cycles++;
    log("----------------------------------------------");
    log("Program Executed in " + cycles + " FDE Cycles.");
    cycles = 0;
    paused = true;
    halted = true;
    document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
    //carryOn=false;
    clearInterval(carryOn);
  } else if (instruction == "901") {
    log("   INP");
    log("Executing Instruction...");
    if (pendingInputValue === null) {
      log("   Waiting for input from RAM 90");
      document.getElementById("pc").value = executedAddress;
      pc = executedAddress;
      setWaitingForInput(true);
      resumeAfterInput = !paused;
      paused = true;
      clearInterval(carryOn);
      document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
      hardwareInputStatus.textContent = "Waiting for INP. Enter a value and press Enter.";
      hardwareInput.focus();
    }
    else {
      inp = pendingInputValue;
      pendingInputValue = null;
      cycles++;
      document.getElementById("cell_90").value = String(inp);
      log("   Read input from RAM 90: " + inp);
      document.getElementById("acc").value = inp;
      hardwareInputStatus.textContent = "INP read " + inp + " from RAM 90.";
    }

  } else if (instruction == "902") {
    log("   OUT");
    log("Executing Instruction...");
    var outputValue = document.getElementById("acc").value;
    log("   Write accumulator value " + outputValue + " to RAM 91");
    cycles++;
    document.getElementById("cell_91").value = outputValue;
  } else if (instruction == "903") {
    log("   RET");
    log("Executing Instruction...");
    if (returnStack.length === 0 || (interruptContext !== null && returnStack.length <= interruptContext.returnStackDepth)) {
      pauseOnInstructionError(executedAddress, "Return stack underflow: RET has no matching JSR.");
    } else {
      pc = returnStack.pop();
      document.getElementById("pc").value = pc;
      updateReturnStackDepth();
      cycles++;
      log("   Pop return address " + pc + " from the return stack and set PC to it.");
    }
  } else if (instruction.startsWith("903")) {
    pauseOnInstructionError(executedAddress, "RET does not take an operand.");
  } else if (instruction == "904") {
    log("   PHA");
    log("Executing Instruction...");
    if (accumulatorStack.length === accumulatorStackCapacity) {
      pauseOnInstructionError(executedAddress, "Accumulator stack overflow (100 entries).");
    } else {
      accumulatorStack.push(document.getElementById("acc").value);
      updateAccumulatorStack();
      cycles++;
      log("   Push the accumulator onto the accumulator stack.");
    }
  } else if (instruction == "905") {
    log("   PLA");
    log("Executing Instruction...");
    if (accumulatorStack.length === 0) {
      pauseOnInstructionError(executedAddress, "Accumulator stack underflow: PLA has no value to pop.");
    } else {
      document.getElementById("acc").value = accumulatorStack.pop();
      updateAccumulatorStack();
      cycles++;
      log("   Pop the accumulator stack into the accumulator.");
    }
  } else if (instruction.startsWith("904") || instruction.startsWith("905")) {
    pauseOnInstructionError(executedAddress, (instruction.startsWith("904") ? "PHA" : "PLA") + " does not take an operand.");
  } else if (instruction == "906") {
    log("   RTI");
    log("Executing Instruction...");
    if (interruptContext === null) {
      pauseOnInstructionError(executedAddress, "RTI has no active interrupt.");
    } else if (returnStack.length !== interruptContext.returnStackDepth) {
      pauseOnInstructionError(executedAddress, "RTI requires all ISR subroutines to return first.");
    } else {
      const saved = interruptContext;
      interruptContext = null;
      for (const register of ["pc", "mar", "mdr", "cir", "acc"]) {
        document.getElementById(register).value = saved[register];
      }
      pc = Number(saved.pc);
      setWaitingForInput(saved.waitingForInput && pendingInputValue === null);
      resumeAfterInput = waitingForInput && saved.resumeAfterInput;
      if (waitingForInput) {
        clearInterval(carryOn);
        paused = true;
        document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
        hardwareInputStatus.textContent = "Waiting for INP. Enter a value and press Enter.";
      }
      cycles++;
      log("   Restored CPU registers and returned to address " + pc + ".");
      irqStatus.textContent = "IRQ complete: returned from ISR1.";
    }
  } else if (instruction.startsWith("906")) {
    pauseOnInstructionError(executedAddress, "RTI does not take an operand.");
  } else if (instruction.startsWith("4")) {
    log("   JSR");
    log("Executing Instruction...");
    var callOperand = /^4([@#]?)(\d{1,2})$/.exec(instruction);
    var target = callOperand ? Number(callOperand[2]) : NaN;
    if (callOperand && callOperand[1] === "@") {
      var indirectValue = document.getElementById("cell_" + target).value;
      target = /^\d{1,3}$/.test(indirectValue) ? Number(indirectValue) : NaN;
    }
    if (!Number.isInteger(target) || target < 0 || target > 99) {
      pauseOnInstructionError(executedAddress, "JSR requires a valid address from 0 to 99.");
    } else if (pc > 99) {
      pauseOnInstructionError(executedAddress, "JSR has no valid return address after RAM 99.");
    } else if (returnStack.length === returnStackCapacity) {
      pauseOnInstructionError(executedAddress, "Return stack overflow (100 entries).");
    } else {
      returnStack.push(pc);
      updateReturnStackDepth();
      log("   Push return address " + pc + " onto the return stack.");
      pc = target;
      document.getElementById("pc").value = pc;
      cycles++;
      log("   Set PC to subroutine address " + pc + ".");
    }
  } else {
    var opcode = instruction.substr(0, 1);
    var operandAddress = instruction.substr(1);
    var operand;
    var direct = false;
    if (operandAddress.substr(0, 1) == "@") {  //Indirect Addressing
      operand = parseInt(document.getElementById("cell_" + operandAddress.substr(1)).value);
    } else if (operandAddress.substr(0, 1) == "#") {  //Direct Addressing
      direct = true;
      operand = operandAddress.substr(1);
    } else {
      operand = operandAddress;
    }
    var accumulator = parseInt(document.getElementById("acc").value)
    if (opcode == "1") {
      //ADD
      log("   ADD");
      log("Executing Instruction...");
      cycles++;
      var mdr;
      if (direct) {
        mdr = parseInt(operand);
        log("   Direct Addressing: Set MDR to the operand of the current instruction: " + operand);
        document.getElementById("mdr").value = mdr;
      } else {
        mdr = parseInt(document.getElementById("cell_" + operand).value);
        log("   Set MAR to the operand of the current instruction: " + operand);
        log("   Fetch data at the location held by the MAR and store it in the MDR: " + mdr);
        document.getElementById("mar").value = operand;
        document.getElementById("mdr").value = mdr;
      }
      log("   Add MDR value to the Accumulator and store the result in the Accumulator: " + accumulator + "+" + mdr + "=" + (accumulator + mdr));
      accumulator += mdr;
      document.getElementById("acc").value = accumulator;
    } else if (opcode == "2") {
      //SUB
      log("   SUB");
      log("Executing Instruction...");
      cycles++;
      var mdr;
      if (direct) {
        mdr = parseInt(operand);
        log("   Direct Addressing: Set MDR to the operand of the current instruction: " + operand);
        document.getElementById("mdr").value = mdr;
      } else {
        mdr = parseInt(document.getElementById("cell_" + operand).value);
        log("   Set MAR to the operand of the current instruction: " + operand);
        log("   Fetch data at the location held by the MAR and store it in the MDR: " + mdr);
        document.getElementById("mar").value = operand;
        document.getElementById("mdr").value = mdr;
      }
      log("   Subtract MDR value from the Accumulator and store the result in the Accumulator: " + accumulator + "-" + mdr + "=" + (accumulator - mdr));
      accumulator -= mdr;
      document.getElementById("acc").value = accumulator;
    } else if (opcode == "5") {
      //LDA
      log("   LDA");
      log("Executing Instruction...");
      cycles++;
      var mdr;
      if (direct) {
        mdr = parseInt(operand);
        log("   Direct Addressing: Set MDR to the operand of the current instruction: " + operand);
        document.getElementById("mdr").value = mdr;
      } else {
        mdr = parseInt(document.getElementById("cell_" + operand).value);
        log("   Set MAR to the operand of the current instruction: " + operand);
        log("   Fetch data at the location held by the MAR (" + operand + ") and store it in the MDR: " + mdr);
        document.getElementById("mar").value = operand;
        document.getElementById("mdr").value = mdr;
      }
      document.getElementById("acc").value = mdr;
      log("   Store the MDR value in the Accumulator: " + mdr);

    } else if (opcode == "3") {
      //STA
      log("   STA");
      log("Executing Instruction...");
      cycles++;
      log("   Set MAR to the operand of the current instruction: " + operand);
      var mdr = parseInt(document.getElementById("acc").value);
      log("   Set MDR to the value held in the Accumulator: " + mdr);
      log("   Store MDR value " + mdr + " at the memory location held in the MAR: " + operand);
      document.getElementById("mar").value = operand;
      document.getElementById("mdr").value = mdr;
      document.getElementById("cell_" + operand).value = mdr;
    } else if (opcode == "6") {
      //BRA
      log("   BRA");
      log("Executing Instruction...");
      cycles++;
      document.getElementById("pc").value = operand;
      pc = parseInt(operand);
      log("   Set PC to the operand of the instruction: " + operand);


    } else if (opcode == "7") {
      //BRZ
      log("   BRZ");
      log("Executing Instruction...");
      cycles++;
      log("   Check if the value held in the accumulator is 0")
      if (accumulator == 0) {
        log("   0==0 - true");
        log("   Set PC to the operand of the instruction: " + operand);
        document.getElementById("pc").value = operand;
        pc = parseInt(operand);
      } else {
        log("   " + accumulator + "==0 - false");
      }
    } else if (opcode == "8") {
      //BRP
      log("   BRP");
      log("Executing Instruction...");
      cycles++;
      log("   Check if the value held in the accumulator is postive (>=0)")
      if (accumulator >= 0) {
        log("   " + accumulator + ">=0 - true");
        log("   Set PC to the operand of the instruction: " + operand);
        document.getElementById("pc").value = operand;
        pc = parseInt(operand);
      } else {
        log("   " + accumulator + ">=0 - false");
      }


    }
  }
  updateHardwareController();

  var nextProgramCounter = parseInt(document.getElementById("pc").value);
  var nextEditorLineNumber = lineNumberLookup[nextProgramCounter];
  setActiveRAMCell(nextEditorLineNumber === undefined ? executedAddress : nextProgramCounter);
  runningLineSwitch(true, nextEditorLineNumber === undefined ? editorLineNumber : nextEditorLineNumber);

}

function step() {
  clearInterval(carryOn);
  paused = true;
  document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
  processInstruction();
}

function resumeProgramAfterInput() {
  clock = document.getElementById("clock").value;
  paused = false;
  document.getElementById("pausebtn").innerHTML = '<i class="fa fa-pause"></i>';
  carryOn = setInterval(processInstruction, parseInt(timelapse / clock));
}

function run() {
  clearInterval(carryOn);
  cycles = 0;
  resetStacks();
  interruptContext = null;
  halted = false;
  irqStatus.textContent = interruptAddress === null
    ? "IRQ unavailable: no ISR1 instruction is loaded."
    : "IRQ ready: ISR1 at RAM " + pad(interruptAddress, 2) + ".";
  setWaitingForInput(false);
  resumeAfterInput = false;

  //Reset Registers
  document.getElementById("pc").value = "00";
  document.getElementById("mar").value = "00";
  document.getElementById("mdr").value = "00";
  document.getElementById("acc").value = "00";

  //scan code for labels
  scanCode();
  if (lineNumberLookup[0] !== undefined) {
    setActiveRAMCell(0);
    runningLineSwitch(true, lineNumberLookup[0]);
  }

  clock = document.getElementById("clock").value;
  paused = false;
  document.getElementById("pausebtn").innerHTML = '<i class="fa fa-pause"></i>';
  carryOn = setInterval(processInstruction, parseInt(timelapse / clock));

}

function pause() {
  if (waitingForInput) {
    hardwareInput.focus();
    return;
  }
  if (!paused) {
    clearInterval(carryOn);
    paused = true;
    document.getElementById("pausebtn").innerHTML = '<i class="fa fa-play"></i>';
  } else {
    paused = false;
    document.getElementById("pausebtn").innerHTML = '<i class="fa fa-pause"></i>';
    if (cycles == 0 && interruptContext === null) {
      run();
    } else {
      clock = document.getElementById("clock").value;
      carryOn = setInterval(processInstruction, parseInt(timelapse / clock));
    }
  }
}

function saveProgram() {
  //generate_and_download();
  generateDownloadLMC();
}


// Load selected file into the editor

function selectProgram() {


  var option = document.getElementById("files").options[document.getElementById("files").selectedIndex].value;
  var theCode;

  console.log("File Length: " + externalFile.length);
  console.log("File Object: " + externalFile);

  // We need to set the value 
  if (option === '100') {

    if (externalFile.length === 0) {
      console.log("External file not loaded");
      alert("Please choose an LMC file to upload.");
      return;

    }
    else {
      
      theCode = externalFile;
      
      console.log("Clearing the input file element")

      const elemFile = document.getElementById('fileSelect');
        elemFile.value = null;
      elemFile.dispatchEvent(new Event('change'))
  
    }
  }

  else {
    theCode = document.getElementById("code" + option).innerText
  }


  if (confirm("Load the selected program into the editor? This will replace the current contents.")) {
    
    aceEditor.setValue(theCode);
    aceEditor.resize()
    aceEditor.navigateFileEnd();

    
  }


  load();
}

function clearInputFile(f){
    if(f.value){
        try{
            f.value = ''; //for IE11, latest Chrome/Firefox/Opera...
        }catch(err){ }
        if(f.value){ //for IE5 ~ IE10
            var form = document.createElement('form'),
                parentNode = f.parentNode, ref = f.nextSibling;
            form.appendChild(f);
            form.reset();
            parentNode.insertBefore(f,ref);
        }
    }
}


document.getElementById("ace-editor-id").addEventListener('keydown', function (e) {
  if (e.keyCode === 9) { // tab was pressed
    // get caret position/selection
    var start = this.selectionStart;
    var end = this.selectionEnd;

    var target = e.target;
    var value = target.value;

    // set textarea value to: text before caret + tab + text after caret
    target.value = value.substring(0, start)
      + "\t"
      + value.substring(end);

    // put caret at right position again (add one for the tab)
    this.selectionStart = this.selectionEnd = start + 1;

    // prevent the focus lose
    e.preventDefault();
  }
}, false);


function runningLineSwitch(state, lineNo) {



  var Range = ace.require('ace/range').Range;
  if (state) {

    aceEditor.getSession().removeMarker(currentLineMarker);
    currentLineMarker = aceEditor.session.addMarker(new Range(lineNo, 0, lineNo, 1), "ace-running-line", "fullLine");

  } else {

    aceEditor.getSession().removeMarker(currentLineMarker);


    //marker = editor.getSession().addMarker(new range.Range(7, 0, 7, 2000), "warning", "line", true);
  }





}



// Syntax highlighting
function highlightSyntax() {
  const text = editor.innerText;
  const highlighted = text
    .replace(/\b(MOV|ADD|SUB|JMP|CMP|INC|DEC)\b/g, '<span class="keyword">$1</span>')
    .replace(/\b(R[0-9]+)\b/g, '<span class="register">$1</span>');
  editor.innerHTML = highlighted;
  placeCaretAtEnd(editor);
}

function placeCaretAtEnd(el) {
  const range = document.createRange();
  const sel = window.getSelection();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}


// Runs on startup - download function. I dont know why this is like this
// Cant there be an easier way to just download a file ? 
//
document.getElementById("downloadBtn").addEventListener("click", function () {

  // get data from ACE
  const data = aceEditor.getSession().getValue();

  // Convert to a Blob - keep it plain - LMC is the extension we gonna use. 
  const blob = new Blob([data], { type: "text/plain" });

  // Create a temporary URL
  const url = URL.createObjectURL(blob);

  // Create a temporary link
  const a = document.createElement("a");
  a.href = url;
  a.download = "unigib.lmc"; // ✅ filename here - they can associate this with VS Code.. easy enough
  document.body.appendChild(a);

  // Trigger download
  a.click();

  // Cleanup
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

// Runs on startup = triggered by choosing a file to load into the ACE Editor
document.getElementById('fileSelect').addEventListener('change', function () {

  const file = this.files[0];
  const reader = new FileReader();

  reader.onload = function () {

    //console.log(reader.result);
    if (reader.result.length < 5120) {
      externalFile = reader.result;
    }
    else {
      alert("The selected file is too large. Please choose a file smaller than 5 KB.");
    }

    //aceEditor.setValue(theCode.toString());
    //aceEditor.resize()
    //aceEditor.navigateFileEnd();

  };

  console.log("Reading file...");

  try {

    // Check to see if there is anything there
    console.log("typeof: " + typeof file)
    if (file === undefined) {
      console.log("Undefined file");
      externalFile = "";
      return;
    }

    reader.readAsText(file);
  } catch (error) {
    // Code to handle the error
    console.error("An error occurred: ", error.message);
    externalFile = "";
  } finally {
    // Code that will run regardless of the try/catch result
    console.log("File Loaded - Execution completed.");
  }



});

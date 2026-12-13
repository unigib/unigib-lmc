# Little Man Computer (LMC) CPU Simulator

<p align="center">
  <img src="./images/university-of-gibraltar.png" alt="University of Gibraltar logo" width="160">
</p>

An interactive Little Man Computer simulator for learning how a simple stored-program computer works and how to write assembly-style programs.

## What is the Little Man Computer?

The Little Man Computer (LMC) is an educational model of a computer. It represents the main ideas of a real processor with a small set of registers, a simple instruction set, and a numbered set of memory locations called mailboxes.

This simulator models a machine with 100 mailboxes, numbered `00` through `99`. Instructions and data share the same memory, illustrating the stored-program (Von Neumann) idea: a program is stored in memory just like the values it operates on.

The simulator displays the fetch, decode, and execute (FDE) cycle. You can step through the machine one instruction at a time and observe the registers, memory, output, and hardware controller change.

## Open the simulator

Open the hosted [Little Man Computer - LMC/CPU Simulator](https://main.d3tq1x4i23k34r.amplifyapp.com/), or use the main simulator page, [`index.html`](./index.html), locally in a modern browser. You can also serve this folder with a local web server such as the VS Code Live Server extension. Some libraries and icons are loaded from external CDNs, so an internet connection may be needed.

No build step is required.

## Getting started

1. Open the simulator and choose an example from the program list, then select **Load** to put it in the editor.
2. Select **Load into RAM** to assemble the editor contents into memory and reset the machine.
3. Use the single-step button beside the Program Counter to run one instruction, or select **Run Program** to execute continuously.
4. Use **Run/Pause** to pause or resume continuous execution.
5. When a program executes `INP`, enter a whole number from -999 to 999 in the hardware input field and press **Enter**. If no value is queued, the program waits and the input console's border lights up until a value is entered. `OUT` writes the accumulator to RAM `91` and its three-digit display.
6. Watch the editor line marker, active RAM cell, registers, and Current FDE feed to follow execution.

The RAM view colors instruction locations green and `DAT` locations orange. A white outline marks the currently active instruction. Labels let instructions refer to memory locations by name rather than by number.

## Interface layout

On wide screens, the program editor is on the left, with the CPU and Current FDE panels beside each other. RAM spans the combined width beneath them, and the hardware controller spans the row below. On narrower screens, the panels stack vertically.

The Current FDE feed scrolls inside its panel instead of expanding the page and pushing RAM or the hardware controller down. Use the **Light mode**/**Dark mode** button in the header to change the appearance; the selected theme is remembered by the browser. The example selector, **Load**, **Save**, and file picker are grouped below the editor. **Load** puts the selected example in the editor, **Save** downloads the current program, and the file picker imports `.lmc` or `.txt` files. Use **Load into RAM** to assemble the editor contents into memory.

## The machine

- **Program Counter (PC):** Holds the address of the next instruction to fetch. In the simulator it is displayed as a decimal address.
- **Memory Address Register (MAR):** Shows the address currently being accessed.
- **Memory Data Register (MDR):** Shows the value read from or written to memory.
- **Current Instruction Register (CIR):** Holds the instruction that was fetched.
- **Accumulator (ACC):** Holds the value used by arithmetic, input, and output instructions.
- **RAM:** 100 mailboxes (`00`–`99`) shared by instructions and data.
- **Return stack:** Up to 100 return addresses, stored separately from RAM for subroutine calls.
- **Accumulator stack:** Up to 100 accumulator values, stored separately from RAM and the return stack.

In a typical FDE cycle, the CPU fetches the instruction at the PC, increments the PC, decodes the instruction, and executes it. A branch instruction can replace the incremented PC with a different address.

## Instruction reference

`xx` means a mailbox address. The instruction set used by this simulator is:

| Mnemonic | Typical machine code | Meaning and operation |
| --- | --- | --- |
| `INP` | `901` | Read the queued hardware input at RAM `90` into the accumulator. |
| `OUT` | `902` | Write the accumulator to RAM `91` and its three-digit display. |
| `LDA xx` | `5xx` | Copy the value in mailbox `xx` into the accumulator. |
| `STA xx` | `3xx` | Copy the accumulator into mailbox `xx`. |
| `ADD xx` | `1xx` | Add the value in mailbox `xx` to the accumulator. |
| `SUB xx` | `2xx` | Subtract the value in mailbox `xx` from the accumulator. |
| `BRA xx` | `6xx` | Set the PC to `xx`. |
| `BRZ xx` | `7xx` | Set the PC to `xx` if the accumulator is zero. |
| `BRP xx` | `8xx` | Set the PC to `xx` if the accumulator is zero or positive. |
| `JSR xx` | `4xx` | Push the next instruction's address onto the return stack and jump to `xx`. |
| `RET` | `903` | Pop a return address from the stack and jump back to it. |
| `PHA` | `904` | Push the accumulator value onto the accumulator stack without changing it. |
| `PLA` | `905` | Pop the accumulator stack into the accumulator. |
| `RTI` | `906` | Restore the saved CPU registers and return from an interrupt. |
| `HLT` | `000` | Stop program execution. |
| `label DAT [value]` | Not an instruction | Reserve one mailbox for a value; the initial value is optional. |

`BRP` treats zero as positive. Arithmetic is performed in the accumulator. `INP` copies the value supplied at RAM `90` into the accumulator; `OUT` copies the accumulator to RAM `91`.

### Addressing operands

By default, an instruction operand names a mailbox. For example, `LDA COUNT` loads the value stored at the address labelled `COUNT`. This simulator also demonstrates two operand prefixes:

- `#value` supplies a numeric constant directly, as in `LDA #5`.
- `@address` uses the value in the named mailbox as another address (indirect addressing).

These prefixes are extensions provided by this simulator; other LMC implementations may use different syntax or may not support them.

### Subroutines

`JSR` accepts a numeric address or label, and `RET` returns to the instruction after the matching call. Calls can be nested up to 100 levels; their return addresses do not use RAM. The accumulator is shared with the caller, so a subroutine can use it to receive or return a value.

```text
        LDA #5
        JSR ADD_TWO
        OUT              ; outputs 7
        HLT

ADD_TWO JSR ADD_ONE
        JSR ADD_ONE
        RET
ADD_ONE ADD #1
        RET
```

The return stack is cleared when loading a program or starting a new run, but not when pausing or stepping. An unmatched `RET`, stack overflow, invalid call target, or a `JSR` at address `99` pauses execution with an error in the FDE feed. Correct the problem before resuming; the failing instruction remains the next instruction. The stack stores return addresses only, not general-purpose data.

Select **View** beside Return stack to open a live, non-modal dialog while stepping or running. It shows both stacks as boxed entries, from bottom to top. Each pointer is the next free slot (equal to the depth; `100` means full). Both stacks are last-in, first-out (LIFO), not FIFO, and are separate from the RAM-based data stack in the **LMCStack** example.

`PHA` saves the current accumulator value on its own stack; `PLA` restores the most recently saved value into the accumulator. They take no operand and do not affect return addresses. The accumulator stack is cleared when loading a program or starting a new run, but not when pausing or stepping. `PLA` on an empty stack or `PHA` on a full stack pauses at the failing instruction with an error in the FDE feed, leaving the stack and accumulator unchanged.

### Interrupts

The **IRQ** button requests an interrupt without using a RAM mailbox. Define the handler with the uppercase label `ISR1` on its first instruction and finish it with `RTI`:

```text
LOOP    BRA LOOP
ISR1    LDA #100
        STA 99
        RTI
```

Load the program into RAM, start or step it, and press **IRQ**. Between instructions, the CPU saves PC, MAR, MDR, CIR and ACC, then points PC at `ISR1`. The handler occupies normal RAM and may change RAM or call subroutines; those changes remain after `RTI` restores the registers. Return from all handler subroutines using `RET` before `RTI`. `RTI` without an interrupt, or while an ISR subroutine has not returned, pauses with an error.

An IRQ is accepted while running or paused, including while waiting for `INP`; when paused, step or resume to execute the handler. An interrupted `INP` resumes waiting after `RTI` if no input is queued. Further IRQ presses during the handler are ignored, not queued. A halted program cannot accept an IRQ until restarted. Loading a program or starting a new run clears any active interrupt. The handler address comes from the program loaded into RAM, so reload after editing it. The **IRQ interrupt** example demonstrates this feature.

## Writing a program

Instructions are written one per line. A label gives a name to the address of an instruction or data item. Labels are written before the instruction, for example `LOOP:`. The assembler also accepts the label form without a colon. Mnemonics and labels are case-sensitive in this simulator; use uppercase mnemonics consistently.

Use a semicolon to start a line comment or to add a comment after an instruction:

```text
; Count down from an input value
        INP
        STA COUNT
LOOP:   OUT
        SUB ONE
        STA COUNT
        BRP LOOP
        HLT

ONE     DAT 1
COUNT   DAT
```

For input `3`, this program outputs `3`, `2`, `1`, and `0`, then halts. `ONE` and `COUNT` label data mailboxes; the instructions use those labels instead of hard-coding their addresses.

### Programming tips

- Keep the program and its data within the 100 available mailboxes.
- Leave room for data: each `DAT` declaration uses a mailbox just like an instruction.
- Check that every branch target is a valid instruction address. Branching into data will make the data value be interpreted as an instruction.
- Initialize data before relying on its value. `DAT` without a value starts at zero.
- `STA` changes RAM, so stepping through a loop is a useful way to see both the accumulator and stored values change.
- An unconditional branch can create an infinite loop; pause continuous execution if needed.
- The program and its data use the same mailboxes. If there are too many lines and data items, they will not fit in memory.

### A first addition program

```text
        INP
        STA FIRST
        INP
        ADD FIRST
        OUT
        HLT

FIRST   DAT
```

The first input is saved in `FIRST`. The second input is added to it, and `OUT` displays the sum at RAM `91`. Enter `4` and then `7` in the hardware input field when prompted; the output should be `11`.

### Questions to explore

- Step through the addition example. When does the PC increment? When does the accumulator change?
- Before running the countdown example, predict how many times `OUT` will execute for an input of `3`.
- Change `BRP LOOP` to `BRZ LOOP`. How does the output change, and why?
- Which RAM addresses contain instructions and which contain data? How do the RAM colors and labels help you tell?
- Write a program that accepts two values and outputs the larger one. Which branch instructions will you need?

## Hardware controller

The hardware controller is arranged as a horizontal device strip. RAM `90` is the keyboard input device with a yellow three-digit display; RAM `91` is the green three-digit output display updated by `OUT`. RAM `92` and `93` drive red three-digit displays, `94` is connected to a momentary push button, `95` to the toggle switch, and `96`–`99` drive LEDs. The RAM cells retain signed values; the three-digit displays show `---` for values outside their display range (`-99` to `999`). Hold the push button with a mouse, touch, Space, or Enter to set RAM `94` to `001`; releasing it sets RAM `94` to `000`. The button's state overrides writes to that mailbox during execution, so reserve it for input.

Try the **Hardware Controller** example and step through its instructions while watching the RAM and device panel.
For a continuously running button demonstration, choose **Momentary button and LED** and select **Run Program**. Hold **PUSH** to light LED `99` at full brightness; release it to turn the LED off. The loop polls RAM `94`, so the LED changes on the next pass. Pause to stop the loop.

## Example programs and files

Choose an example from the simulator's program list and select **Load** to put it in the editor:

- **Adding 2 inputs** — add two entered values.
- **Max of 2 inputs** — output the larger of two entered values.
- **Count down timer** — count down from an entered value.
- **Multiplying 2 inputs** — multiply two entered values.
- **Triangular Numbers** — generate a sequence of triangular numbers.
- **Factorial of...** — calculate a factorial.
- **Immediate Addressing** — demonstrate immediate operands.
- **Indirect Addressing** — demonstrate indirect memory addressing.
- **Hardware Controller** — interact with the displays, LEDs, and switch.
- **Momentary button and LED** — continuously poll the push button and turn LED `99` on while it is held.
- **Count up to input** — count from zero up to the entered value.
- **Borja's inspired count up timer** — a count-up timer example.
- **LMCStack** — push three inputs onto a stack, then pop and output them in reverse order.
- **Subroutine calls** — use nested `JSR` and `RET` instructions with the separate return stack.
- **Watch the return stack** — open **View** and step through three nested calls; addresses `01`, `05`, and `07` are pushed, then popped in reverse order. The program outputs `3` and `1`.
- **Accumulator stack (PHA / PLA)** — watch both stacks during a subroutine call; values `12` and `34` are pushed and then popped in reverse order. The program outputs `34` and `12`.
- **IRQ interrupt** — press IRQ while the main loop runs to increment a separate interrupt counter.

Programs can also be loaded from `.lmc` and `.txt` files using the file input. The **Save** button exports the editor contents.

## Background and attribution

The Little Man Computer model is commonly attributed to **Dr. Stuart Madnick**, who developed it in 1965 as an educational model of computer operation. Read more about the model in the [Little Man Computer article](https://en.wikipedia.org/wiki/Little_man_computer).

This simulator is based on the LMC simulator by [101Computing](https://www.101computing.net/lmc-simulator/). The original project identifies 101Computing as the source of its LMC CPU and FDE-cycle simulator. This version extends that work with a Gibraltar University presentation, an Ace-based code editor and syntax highlighting, and a hardware controller with displays, LEDs, and a switch.

The University of Gibraltar is credited in the simulator interface for its educational version and enhancements. The repository's [`LICENSE`](./LICENSE) credits **Dave Robertson** and licenses this repository under the MIT License. Attribution and licensing for bundled third-party software and external services remain with their respective authors and providers.

Related projects and resources:

- [101Computing LMC Simulator](https://www.101computing.net/lmc-simulator/) — source simulator and LMC learning material.
- [Little Man Computer (Wikipedia)](https://en.wikipedia.org/wiki/Little_man_computer) — background on the educational computer model.
- [Ace Editor](https://ace.c9.io/) — browser-based code editor used by this simulator.
- [University of Gibraltar](https://www.unigib.edu.gi/) — institution credited in this educational version.
- The page also loads libraries from third parties, including [jQuery](https://jquery.com/), [jQuery UI](https://jqueryui.com/), [Knockout](https://knockoutjs.com/), [Font Awesome](https://fontawesome.com/v4/), and the [AWS SDK for JavaScript](https://github.com/aws/aws-sdk-js). Their respective authors and licenses apply.

## License

See [`LICENSE`](./LICENSE) for the license applying to this repository. Bundled third-party files and externally loaded libraries may have their own licenses and terms.

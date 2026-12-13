// ===============================
// File: lmc_highlight_rules.js
// ===============================
ace.define("ace/mode/lmc_highlight_rules", ["require", "exports", "module", "ace/lib/oop", "ace/mode/text_highlight_rules"], function (require, exports, module) {
    "use strict";

    var oop = require("ace/lib/oop");
    var TextHighlightRules = require("ace/mode/text_highlight_rules").TextHighlightRules;

    var OPCODES = [
        "ADD", "SUB", "STA", "LDA",
        "BRA", "BRZ", "BRP", "JSR",
        "INP", "OUT", "HLT", "RET", "PHA", "PLA", "RTI", "COB", "DAT"
    ];

    var LmcHighlightRules = function () {
        var opcodeRegex = "\\b(?:" + OPCODES.join("|") + ")\\b";

        this.$rules = {
            start: [
                // Comments
                { token: "comment.line", regex: ";.*$" },
                { token: "comment.line", regex: "//.*$" },

                // Labels (optional colon)
                {
                    token: "entity.name.label",
                    regex: "^[A-Za-z_][A-Za-z0-9_]*:?"
                },

                // Valid opcodes
                {
                    token: "keyword.control",
                    regex: opcodeRegex,
                    caseInsensitive: true
                },

                // Invalid opcodes (any ALL-CAPS word not matched above)
                {
                    token: "invalid.illegal",
                    regex: "\\b[A-Z]{2,}\\b"
                },

                // Numbers
                { token: "constant.numeric", regex: "\\b\\d+\\b" },

                // Whitespace
                { token: "text", regex: "\\s+" }
            ]
        };

        this.normalizeRules();
    };

    oop.inherits(LmcHighlightRules, TextHighlightRules);
    exports.LmcHighlightRules = LmcHighlightRules;
});


// ===============================
// File: lmc_completions.js
// ===============================
ace.define("ace/mode/lmc_completions", ["require", "exports", "module"], function (require, exports, module) {
    "use strict";

    var completions = [
        { caption: "ADD", value: "ADD ", meta: "opcode" },
        { caption: "SUB", value: "SUB ", meta: "opcode" },
        { caption: "LDA", value: "LDA ", meta: "opcode" },
        { caption: "STA", value: "STA ", meta: "opcode" },
        { caption: "BRA", value: "BRA ", meta: "opcode" },
        { caption: "BRZ", value: "BRZ ", meta: "opcode" },
        { caption: "BRP", value: "BRP ", meta: "opcode" },
        { caption: "JSR", value: "JSR ", meta: "opcode" },
        { caption: "RET", value: "RET", meta: "opcode" },
        { caption: "PHA", value: "PHA", meta: "opcode" },
        { caption: "PLA", value: "PLA", meta: "opcode" },
        { caption: "RTI", value: "RTI", meta: "opcode" },
        { caption: "INP", value: "INP", meta: "opcode" },
        { caption: "OUT", value: "OUT", meta: "opcode" },
        { caption: "HLT", value: "HLT", meta: "opcode" },
        { caption: "COB", value: "COB", meta: "opcode" },
        { caption: "DAT", value: "DAT 0", meta: "directive" }
    ];

    exports.getCompletions = function (prefix) {
        if (!prefix) return [];
        prefix = prefix.toUpperCase();

        return completions.filter(function (c) {
            return c.caption.indexOf(prefix) === 0;
        });
    };
});




// ===============================
// File: mode-lmc.js
// ===============================
ace.define("ace/mode/lmc", [
    "require",
    "exports",
    "module",
    "ace/lib/oop",
    "ace/mode/text",
    "ace/mode/lmc_highlight_rules",
    "ace/mode/lmc_completions"
], function (require, exports, module) {
    "use strict";

    var oop = require("ace/lib/oop");
    var TextMode = require("ace/mode/text").Mode;
    var LmcHighlightRules = require("ace/mode/lmc_highlight_rules").LmcHighlightRules;
    var LmcCompletions = require("ace/mode/lmc_completions");

    // Instructions that expect an address operand
    var ADDR_OPS = /^(ADD|SUB|LDA|STA|BRA|BRZ|BRP|JSR)$/i;

    // ------------------------------------
    // Collect defined labels
    // ------------------------------------
    function collectLabels(session) {
        var labels = Object.create(null);
        var lines = session.getDocument().getAllLines();

        var labelRegex =
            /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?::|\bADD\b|\bSUB\b|\bLDA\b|\bSTA\b|\bBRA\b|\bBRZ\b|\bBRP\b|\bJSR\b|\bRET\b|\bPHA\b|\bPLA\b|\bRTI\b|\bDAT\b)/i;

        lines.forEach(function (line) {
            var m = labelRegex.exec(line);
            if (m) labels[m[1].toUpperCase()] = true;
        });

        return labels;
    }

    // ------------------------------------
    // Semantic checks
    // ------------------------------------
    function semanticChecks(session) {
        var annotations = [];
        var lines = session.getDocument().getAllLines();
        var labels = collectLabels(session);

        lines.forEach(function (line, row) {
            // Strip comments
            var code = line.replace(/;.*/, "").trim();
            if (!code) return;

            var parts = code.split(/\s+/);
            var op = parts[0];
            var operand = parts[1];
            if (parts.length >= 3 && /^JSR$/i.test(parts[1])) {
                op = parts[1];
                operand = parts[2];
            }
            if (/^JSR$/i.test(op) && operand) {
                operand = operand.replace(/^[@#]/, "");
            }

            // 1) Undefined label usage (data or branch)
            if (parts.length >= 2 && ADDR_OPS.test(op) && /[A-Za-z_]/.test(operand)) {
                var label = operand.toUpperCase();
                if (!labels[label]) {
                    annotations.push({
                        row: row,
                        column: line.indexOf(operand),
                        text: "Undefined label: " + label,
                        type: "error"
                    });
                }
            }

            // 2 + 3) Numeric address checks
            if (parts.length >= 2 && ADDR_OPS.test(op) && /^-?\d+$/.test(operand)) {
                var value = parseInt(operand, 10);

                if (value < 0) {
                    annotations.push({
                        row: row,
                        column: line.indexOf(operand),
                        text: "Negative address not allowed: " + value,
                        type: "error"
                    });
                } else if (value >= 100) {
                    annotations.push({
                        row: row,
                        column: line.indexOf(operand),
                        text: "Address overflow (valid range 0–99): " + value,
                        type: "error"
                    });
                }
            }

            // 2) DAT misuse warning
            if (/^DAT$/i.test(op)) {
                annotations.push({
                    row: row,
                    column: 0,
                    text: "DAT is data, not an executable instruction",
                    type: "warning"
                });
            }
        });

        return annotations;
    }

    // ------------------------------------
    // Mode definition
    // ------------------------------------
    var Mode = function () {
        this.HighlightRules = LmcHighlightRules;
        this.lineCommentStart = ";";
        this.$behaviour = this.$defaultBehaviour;
    };

    oop.inherits(Mode, TextMode);

    (function () {
        this.$id = "ace/mode/lmc";

        this.getCompletions = function (state, session, pos, prefix) {
            return LmcCompletions.getCompletions(prefix);
        };

        this.attachToSession = function (session) {
            var update = function () {
                session.setAnnotations(semanticChecks(session));
            };
            session.on("change", update);
            update();
        };
    }).call(Mode.prototype);

    exports.Mode = Mode;
});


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
        "INP", "OUT", "HLT", "RET", "PHA", "PLA", "RTI", "COB", "DAT", "NOP"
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
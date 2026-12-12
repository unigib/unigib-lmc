// ===============================
// File: lmc_highlight_rules.js
// ===============================
ace.define("ace/mode/lmc_highlight_rules", ["require", "exports", "module", "ace/lib/oop", "ace/mode/text_highlight_rules"], function (require, exports, module) {
    "use strict";

    var oop = require("ace/lib/oop");
    var TextHighlightRules = require("ace/mode/text_highlight_rules").TextHighlightRules;

    var OPCODES = [
        "ADD", "SUB", "STA", "LDA",
        "BRA", "BRZ", "BRP",
        "INP", "OUT", "HLT", "COB", "DAT"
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
// File: mode-lmc.js
// ===============================
ace.define("ace/mode/lmc", ["require", "exports", "module", "ace/lib/oop", "ace/mode/text", "ace/mode/lmc_highlight_rules", "ace/mode/lmc_completions"], function (require, exports, module) {
    "use strict";

    var oop = require("ace/lib/oop");
    var TextMode = require("ace/mode/text").Mode;
    var LmcHighlightRules = require("ace/mode/lmc_highlight_rules").LmcHighlightRules;
    var LmcCompletions = require("ace/mode/lmc_completions");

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
    }).call(Mode.prototype);

    exports.Mode = Mode;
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

/*
Integration notes:
- Place each section into its own file as named above
- Enable Ace language tools:
    editor.setOptions({ enableBasicAutocompletion: true });
- Invalid opcodes are highlighted with 'invalid.illegal'
*/

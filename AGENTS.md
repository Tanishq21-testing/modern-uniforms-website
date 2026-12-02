# Project rules

- The /designlab page (src/pages/designlab/) is a port of a standalone lab; keep every one of its CSS rules prefixed with `.uc-designlab` and never add global selectors there. Why: its reset and layout styles must not leak into the rest of the website.
- Keep the older /design-lab page and its components separate from /designlab until the owner retires it. Why: the owner is reviewing the two side by side.

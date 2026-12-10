<!-- Generated from .rule-library/code-quality/react/re-renders/ref-held-samples.md by `yarn rules:build` — edit the library file, never this one. Rule body: 5305dbf06619 -->

# A Value No Render Reads Is Held in a Ref

- **A value sampled many times a second that only moves a style (an audio level, a pointer position, a playback offset) is held in a ref and written to the element directly, never in state.**
- **Where the render does need something from such a value, state holds only the coarse fact the render reads, such as whether the item is speaking, and the ref holds the samples.**
- **Rendering never reads the ref's `.current`.**

Full rule: .rule-library/code-quality/react/re-renders/ref-held-samples.md

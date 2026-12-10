---
applyTo: '**/*.tsx'
description:
  'Every image, video and embed declares its dimensions before it loads, and fonts used above the
  fold are preloaded'
---

<!-- Generated from .rule-library/ui/design/layout-stability/declared-media-dimensions.md by `yarn rules:build` — edit the library file, never this one -->

# Declared Media Dimensions

Media and type declare their size before anything measures them, so nothing reflows when they load.

## Declare Dimensions Before Anything Measures Them

- **Every image, video and embed carries `width` and `height`, or an `aspect-ratio` box around it.**

```tsx
// Disallowed: the image has no height until it loads, so the caption moves when it arrives.
<figure>
  <img alt={item.name} src={item.portraitUrl} />
  <figcaption>{item.name}</figcaption>
</figure>;

// Correct: the attributes reserve the image's box before the request.
<figure>
  <img alt={item.name} height={320} src={item.portraitUrl} width={240} />
  <figcaption>{item.name}</figcaption>
</figure>;
```

- **Fonts used above the fold are preloaded, so the first paint is not a reflow when the face
  swaps.**

---
description:
  'Every image, video and embed declares its dimensions before it loads, and fonts used above the
  fold are preloaded'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/declared-media-dimensions.md -->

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

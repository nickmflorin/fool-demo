<!-- Rule-sync: e493ed7c223b -->

# Declared Media Dimensions

Media and type declare their size before anything measures them, so nothing reflows when they load.

## Content

### What Belongs Here

This page sets how an image, a video or an embed reserves its box, and which fonts are preloaded.

### What Does Not

| Not this                                         | It goes here instead                                      |
| ------------------------------------------------ | --------------------------------------------------------- |
| A region that loads late or swaps between states | [Stable Region Containers](./stable-region-containers.md) |

## Declare Dimensions Before Anything Measures Them

Every image, video and embed carries `width` and `height` attributes, or sits inside a box with a
fixed `aspect-ratio`. Without them the browser allocates zero height until the resource's intrinsic
size is known, then reflows everything below it.

```tsx
// Disallowed: the image has no height until it loads, so the caption beneath it moves when the
// image arrives.
<figure>
  <img alt={item.name} src={item.portraitUrl} />
  <figcaption>{item.name}</figcaption>
</figure>;

// Correct: the attributes reserve the image's box before the request, so the caption is laid out
// once.
<figure>
  <img alt={item.name} height={320} src={item.portraitUrl} width={240} />
  <figcaption>{item.name}</figcaption>
</figure>;
```

Fonts used above the fold are preloaded. A font that swaps in after first paint re-measures every
line of text it touches, which moves anything laid out beneath.

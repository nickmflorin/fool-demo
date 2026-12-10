import type { SvgText } from './types/index.mts';

import { FontWeight } from '../../constants.mts';

const AmpersandPattern = /&/g;

const LessThanPattern = /</g;

const GreaterThanPattern = />/g;

const DoubleQuotePattern = /"/g;

/**
 * Escapes the characters XML reads as markup, so a text can sit in an element or an attribute.
 */
export const escapeXml = (text: string): string =>
  text
    .replace(AmpersandPattern, '&amp;')
    .replace(LessThanPattern, '&lt;')
    .replace(GreaterThanPattern, '&gt;')
    .replace(DoubleQuotePattern, '&quot;');

/**
 * Builds the SVG `stroke-dasharray` attribute for a dash pattern, or nothing for a solid stroke.
 */
export const dashAttribute = (dash: string | undefined): string =>
  dash === undefined ? '' : ` stroke-dasharray="${dash}"`;

/**
 * Builds the SVG `opacity` attribute for an opacity, or nothing where none is given.
 */
export const opacityAttribute = (opacity: number | undefined): string =>
  opacity === undefined ? '' : ` opacity="${opacity}"`;

/**
 * Builds one SVG `text` element, its content escaped, set in normal weight unless the spec names
 * another.
 */
export const svgText = (spec: SvgText): string =>
  `<text x="${spec.x}" y="${spec.y}" font-size="${spec.size}" ` +
  `font-weight="${spec.weight ?? FontWeight.Normal}" fill="${spec.fill}" ` +
  `text-anchor="${spec.anchor}">${escapeXml(spec.text)}</text>`;

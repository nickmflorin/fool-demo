// Rasterizes text for the frame exporter with CoreText, which falls back to another font for a glyph Menlo lacks.
//
// Reads one JSON request on stdin and writes 8-bit coverage masks to stdout, one after another:
//   { "mode": "cells", "font": "Menlo", "cellW": 8, "cellH": 16, "glyphs": [{ "ch": "a", "bold": false }, ...] }
//     -> cellW * cellH bytes per glyph, in request order
//   { "mode": "block", "font": "Menlo", "size": 96, "w": 1920, "h": 200, "text": "MOTLEY FOOL DEMO", "bold": true }
//     -> w * h bytes, the text centered
import CoreGraphics
import CoreText
import Foundation

struct Glyph: Decodable {
  let ch: String
  let bold: Bool
}

struct Request: Decodable {
  let mode: String
  let font: String
  let cellW: Int?
  let cellH: Int?
  let glyphs: [Glyph]?
  let size: Double?
  let w: Int?
  let h: Int?
  let text: String?
  let bold: Bool?
}

func font(_ name: String, _ size: CGFloat, _ bold: Bool) -> CTFont {
  let base = CTFontCreateWithName(name as CFString, size, nil)
  guard bold, let heavy = CTFontCreateCopyWithSymbolicTraits(base, size, nil, .traitBold, .traitBold) else {
    return base
  }
  return heavy
}

/// Draws text white on black into a gray bitmap and returns its bytes, top row first.
func render(_ text: String, _ ctFont: CTFont, _ w: Int, _ h: Int, x: CGFloat, baseline: CGFloat) -> [UInt8] {
  var bytes = [UInt8](repeating: 0, count: w * h)
  let space = CGColorSpaceCreateDeviceGray()
  bytes.withUnsafeMutableBytes { raw in
    guard
      let context = CGContext(
        data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: space,
        bitmapInfo: CGImageAlphaInfo.none.rawValue)
    else { return }
    context.setAllowsFontSmoothing(false)
    context.setShouldAntialias(true)
    context.setFillColor(gray: 1, alpha: 1)
    let attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): ctFont,
      NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true,
    ]
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
    context.textPosition = CGPoint(x: x, y: baseline)
    CTLineDraw(line, context)
  }
  // CoreGraphics puts the origin at the bottom left, but the bitmap's memory runs from the top row.
  return bytes
}

let input = FileHandle.standardInput.readDataToEndOfFile()
let request = try JSONDecoder().decode(Request.self, from: input)
var out = Data()

if request.mode == "cells", let cellW = request.cellW, let cellH = request.cellH, let glyphs = request.glyphs {
  // The size whose advance fills a cell, and the baseline that centers the line in it.
  let probe = font(request.font, 100, false)
  var glyph = CGGlyph(0)
  var unichar: UniChar = 0x4D
  CTFontGetGlyphsForCharacters(probe, &unichar, &glyph, 1)
  var advance = CGSize.zero
  CTFontGetAdvancesForGlyphs(probe, .horizontal, &glyph, &advance, 1)
  let size = CGFloat(cellW) * 100 / advance.width
  let regular = font(request.font, size, false)
  let bold = font(request.font, size, true)
  let ascent = CTFontGetAscent(regular)
  let descent = CTFontGetDescent(regular)
  let baseline = (CGFloat(cellH) - (ascent + descent)) / 2 + descent
  for entry in glyphs {
    out.append(contentsOf: render(entry.ch, entry.bold ? bold : regular, cellW, cellH, x: 0, baseline: baseline))
  }
} else if request.mode == "block", let size = request.size, let w = request.w, let h = request.h,
  let text = request.text
{
  let ctFont = font(request.font, CGFloat(size), request.bold ?? false)
  let attributes: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): ctFont]
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
  let width = CTLineGetTypographicBounds(line, nil, nil, nil)
  let ascent = CTFontGetAscent(ctFont)
  let descent = CTFontGetDescent(ctFont)
  let baseline = (CGFloat(h) - (ascent + descent)) / 2 + descent
  out.append(contentsOf: render(text, ctFont, w, h, x: (CGFloat(w) - CGFloat(width)) / 2, baseline: baseline))
} else {
  FileHandle.standardError.write("glyphs.swift: unknown request\n".data(using: .utf8)!)
  exit(1)
}
FileHandle.standardOutput.write(out)

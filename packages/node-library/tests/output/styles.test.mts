/* The function `styleText` emits nothing when the stream is not a TTY, which is exactly the case a
   test process runs in. So these assert on the mapping and the membership rather than on escape
   codes, which would be absent here and present in a terminal. */
import assert from 'node:assert/strict';

import { describe, it } from 'vitest';

import type { StyleRole } from '../../src/output/styles.mts';

import { isIconRole, RoleIcons, styled } from '../../src/output/styles.mts';

describe('styles', () => {
  const everyRole: readonly StyleRole[] = [
    'emphasis',
    'error',
    'heading',
    'muted',
    'success',
    'warning',
  ];

  it.each(everyRole)("invariant: '%s' resolves to a format rather than throwing", role => {
    assert.equal(styled(role, 'text'), 'text');
  });

  it('styled returns the text unchanged when the stream carries no color', () => {
    assert.equal(styled('error', 'a message'), 'a message');
  });

  it('styled does not stringify — it takes text, so nothing can arrive as [object Object]', () => {
    assert.equal(styled('muted', ''), '');
  });

  const iconMembership: readonly (readonly [StyleRole, boolean])[] = [
    ['error', true],
    ['success', true],
    ['warning', true],
    ['emphasis', false],
    ['heading', false],
    ['muted', false],
  ];

  it.each(iconMembership)("invariant: '%s' carries an icon: %s", (role, carries) => {
    assert.equal(isIconRole(role), carries);
  });

  it('exactly the three outcome roles have icons', () => {
    assert.deepEqual(Object.keys(RoleIcons).sort(), ['error', 'success', 'warning']);
  });

  it('every icon is a non-empty glyph, so no role marks a line with nothing', () => {
    for (const [role, icon] of Object.entries(RoleIcons)) {
      assert.ok(icon.length > 0, `${role} has an empty icon`);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { matchesSelectedReport, recordedDecisionLabel, selectionHref } from './review-workspace';
describe('review workspace safety helpers', () => {
  it('encodes selected IDs while preserving filters', () => expect(selectionHref('/review?offset=20', 'id/a')).toBe('/review?offset=20&selected=id%2Fa'));
  it('fails closed on mismatched detail identity', () => { expect(matchesSelectedReport('a', 'b')).toBe(false); expect(matchesSelectedReport('a', 'a')).toBe(true); });
  it('does not infer human provenance', () => { expect(recordedDecisionLabel(null)).toBe('Kayıtlı karar yok'); expect(recordedDecisionLabel('auto_accept')).toBe('auto_accept'); });
});

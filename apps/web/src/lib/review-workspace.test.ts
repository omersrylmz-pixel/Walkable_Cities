import { describe, expect, it } from 'vitest';
import { lastReviewOffset, matchesSelectedReport, parseReviewOffset, recordedDecisionLabel, selectionHref, stalePageRecoveryOffset } from './review-workspace';
describe('review workspace safety helpers', () => {
  it('encodes selected IDs while preserving filters and replacing duplicates', () => expect(selectionHref('/review?offset=20&selected=old&selected=older', 'id/a')).toBe('/review?offset=20&selected=id%2Fa'));
  it('rejects unsafe offset syntax and computes the last valid page', () => { expect(parseReviewOffset('1e3')).toBe(0); expect(parseReviewOffset('9007199254740992')).toBe(0); expect(parseReviewOffset('20')).toBe(20); expect(lastReviewOffset(41, 20)).toBe(40); expect(lastReviewOffset(0, 20)).toBe(0); });
  it('selects exactly one stale-page retry and preserves valid/empty/shrink responses', () => { expect(stalePageRecoveryOffset(100, 41, 20, 0)).toBe(40); expect(stalePageRecoveryOffset(0, 0, 20, 0)).toBeNull(); expect(stalePageRecoveryOffset(20, 41, 20, 20)).toBeNull(); expect(stalePageRecoveryOffset(20, 20, 20, 20)).toBeNull(); });
  it('fails closed on mismatched detail identity', () => { expect(matchesSelectedReport('a', 'b')).toBe(false); expect(matchesSelectedReport('a', 'a')).toBe(true); });
  it('does not infer human provenance', () => { expect(recordedDecisionLabel(null)).toBe('Kayıtlı karar yok'); expect(recordedDecisionLabel('auto_accept')).toBe('auto_accept'); });
});

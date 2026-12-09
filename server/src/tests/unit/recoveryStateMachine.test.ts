import { describe, expect, it } from 'vitest';
import { isValidRecoveryTransition } from '@traceback/shared';

describe('Recovery State Machine Transitions', () => {
  it('allows valid sequential recovery workflow transitions', () => {
    expect(isValidRecoveryTransition('SUBMITTED', 'ANALYSING')).toBe(true);
    expect(isValidRecoveryTransition('ANALYSING', 'POTENTIAL_MATCH')).toBe(true);
    expect(isValidRecoveryTransition('POTENTIAL_MATCH', 'CLAIM_INITIATED')).toBe(true);
    expect(isValidRecoveryTransition('CLAIM_INITIATED', 'VERIFICATION')).toBe(true);
    expect(isValidRecoveryTransition('VERIFICATION', 'STAFF_REVIEW')).toBe(true);
    expect(isValidRecoveryTransition('STAFF_REVIEW', 'APPROVED')).toBe(true);
    expect(isValidRecoveryTransition('APPROVED', 'HANDOVER_SCHEDULED')).toBe(true);
    expect(isValidRecoveryTransition('HANDOVER_SCHEDULED', 'RECOVERED')).toBe(true);
  });

  it('blocks illegal state jumps and terminal state mutations', () => {
    expect(isValidRecoveryTransition('VERIFICATION', 'RECOVERED')).toBe(false);
    expect(isValidRecoveryTransition('SUBMITTED', 'APPROVED')).toBe(false);
    expect(isValidRecoveryTransition('RECOVERED', 'DISPUTED')).toBe(false);
    expect(isValidRecoveryTransition('EXPIRED', 'APPROVED')).toBe(false);
    expect(isValidRecoveryTransition('CANCELLED', 'VERIFICATION')).toBe(false);
  });
});
